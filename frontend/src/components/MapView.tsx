import { useEffect, useRef } from 'react'
import L from 'leaflet'


export interface Pin {
  id: string
  lat: number
  lon: number
  kind: 'me' | 'partner' | 'best' | 'hospital' | 'clinic' | 'region'
  title: string
  html?: string        // popup content (trusted, built by us)
  label?: string       // small text shown on the pin
  size?: number        // for region circles
}

const pinIcon = (p: Pin) => L.divIcon({
  className: `pin pin-${p.kind}`,
  html: p.label ? `<span>${escapeHtml(p.label)}</span>` : '',
  iconSize: p.kind === 'me' ? [18, 18] : (p.kind === 'partner' || p.kind === 'best') ? [30, 30] : [12, 12],
  iconAnchor: p.kind === 'me' ? [9, 9] : (p.kind === 'partner' || p.kind === 'best') ? [15, 15] : [6, 6],
})

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}

/** Thin React wrapper over Leaflet. Tiles: CARTO Voyager (OpenStreetMap data). */
export default function MapView({ center, zoom = 12, pins, height = 420, fitToPins = true, onPinClick, focus }: {
  center: [number, number]; zoom?: number; pins: Pin[]; height?: number; fitToPins?: boolean
  onPinClick?: (id: string) => void
  focus?: [number, number] | null   // fly to this point (e.g. the selected clinic)
}) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const fittedFor = useRef('')

  useEffect(() => {
    if (!el.current || map.current) return
    map.current = L.map(el.current, { zoomControl: true, scrollWheelZoom: false, attributionControl: true })
      .setView(center, zoom)
    if (import.meta.env.VITE_DEMO) {
      // Browser demo link: the page may load only its own files, so no map tiles — a schematic grid instead
      map.current.getContainer().classList.add('map-offline')
      map.current.attributionControl.addAttribution('Демо: көше картасы тек толық нұсқада')
    } else {
      // OpenStreetMap tiles — free, no API key. If they fail to load (blocked network), switch to the HOT mirror.
      const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map.current)
      let failed = 0
      osm.on('tileerror', () => {
        if (++failed !== 4 || !map.current) return
        map.current.removeLayer(osm)
        L.tileLayer('https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png', {
          maxZoom: 19, subdomains: 'abc', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, HOT',
        }).addTo(map.current)
      })
    }
    layer.current = L.layerGroup().addTo(map.current)
    return () => { map.current?.remove(); map.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const m = map.current, g = layer.current
    if (!m || !g) return
    g.clearLayers()
    const bounds: L.LatLngExpression[] = []
    for (const p of pins) {
      const ll: L.LatLngExpression = [p.lat, p.lon]
      let marker: L.Layer
      if (p.kind === 'region') {
        marker = L.circleMarker(ll, { radius: p.size ?? 10, color: '#2563eb', weight: 2, fillColor: '#60a5fa', fillOpacity: .35 })
      } else {
        marker = L.marker(ll, { icon: pinIcon(p), title: p.title, zIndexOffset: p.kind === 'me' ? 1000 : (p.kind === 'partner' || p.kind === 'best') ? 500 : 0 })
      }
      if (p.html) (marker as L.Marker).bindPopup(p.html)
      if (onPinClick) marker.on('click', () => onPinClick(p.id))
      marker.addTo(g)
      if (p.kind !== 'hospital' && p.kind !== 'clinic') bounds.push(ll)
    }
    // Re-fit only when the set of places changes (not when just the highlighted pin changes)
    const key = `${center}|${zoom}|` + pins.filter((p) => p.kind !== 'hospital' && p.kind !== 'clinic').map((p) => `${p.id}@${p.lat},${p.lon}`).join(';')
    if (key === fittedFor.current) return
    fittedFor.current = key
    if (fitToPins && bounds.length > 1) m.fitBounds(L.latLngBounds(bounds), { padding: [40, 40], maxZoom: 14 })
    else m.setView(center, zoom)
  }, [pins, center, zoom, fitToPins, onPinClick])

  useEffect(() => {
    if (focus && map.current) map.current.flyTo(focus, Math.max(map.current.getZoom(), 14), { duration: 0.6 })
  }, [focus?.[0], focus?.[1]]) // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={el} className="overflow-hidden rounded-2xl border border-slate-200" style={{ height }} role="region" aria-label="Карта" />
}
