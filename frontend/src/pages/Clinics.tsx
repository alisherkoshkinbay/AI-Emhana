import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Building2, Car, Clock, Crosshair, Footprints, Globe2, MapPin, Navigation, Phone, Stethoscope } from 'lucide-react'
import MapView, { escapeHtml, type Pin } from '../components/MapView'
import { Logo } from '../components/Layout'
import { Badge, Empty, ErrorBox, PageHeader, Spinner } from '../components/ui'
import { errorText, get, type Specialty } from '../lib/api'
import { homeFor, useAuth } from '../lib/auth'
import { fmtWhen } from '../lib/format'

interface NearbyClinic {
  id: number; name: string; address: string; district: string; kind: 'clinic' | 'hospital' | 'trauma'; phone: string; hours: string
  lat: number; lon: number; regionCode: string; regionName: string; distanceKm: number
  specialties: string[]; doctorsCount: number; hasSpecialty: boolean
  nextFree: { at: string; doctorId: number; doctorName: string; specialty: string; specialtyName: string } | null
}
interface OsmPlace { id: string; name: string; type: string; lat: number; lon: number; km: number }

type Place = { label: string; lat: number; lon: number }
const CITIES: Record<string, { name: string; places: Place[] }> = {
  almaty: {
    name: 'Алматы', places: [
      { label: 'Алмалы ауданы', lat: 43.254, lon: 76.92 }, { label: 'Әуезов ауданы', lat: 43.226, lon: 76.86 },
      { label: 'Бостандық ауданы', lat: 43.22, lon: 76.92 }, { label: 'Жетісу ауданы', lat: 43.28, lon: 76.93 },
      { label: 'Медеу ауданы', lat: 43.25, lon: 76.97 }, { label: 'Наурызбай ауданы', lat: 43.2, lon: 76.8 },
      { label: 'Түрксіб ауданы', lat: 43.31, lon: 76.96 }, { label: 'Алатау ауданы', lat: 43.285, lon: 76.83 },
    ],
  },
  astana: { name: 'Астана', places: [{ label: 'Астана, орталық', lat: 51.1605, lon: 71.4704 }] },
  shymkent: { name: 'Шымкент', places: [{ label: 'Шымкент, орталық', lat: 42.3417, lon: 69.5901 }] },
  karaganda: { name: 'Қарағанды', places: [{ label: 'Қарағанды, орталық', lat: 49.8047, lon: 73.1094 }] },
}

const KIND = {
  clinic: { label: 'Емхана', cls: 'bg-brand-50 text-brand-700 ring-brand-200' },
  hospital: { label: 'Аурухана · тәулік бойы', cls: 'bg-violet-50 text-violet-700 ring-violet-200' },
  trauma: { label: 'Травмпункт · тәулік бойы', cls: 'bg-orange-50 text-orange-700 ring-orange-200' },
}

/** Road distance is ~1.35× the straight line in a city; average speeds: car 22 km/h, walking 4.8 km/h. */
function travel(km: number) {
  const road = km * 1.35
  return { car: Math.max(3, Math.round(road / 22 * 60 + 3)), walk: Math.round(road / 4.8 * 60) }
}

function haversine(a: Place, lat: number, lon: number) {
  const R = 6371, r = (x: number) => x * Math.PI / 180
  const h = Math.sin(r(lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(lat)) * Math.sin(r(lon - a.lon) / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

const OSM_TYPE: Record<string, string> = { hospital: 'Аурухана', clinic: 'Емхана', doctors: 'Дәрігерлік кабинет' }

/** Real medical facilities from OpenStreetMap (works in the browser, needs internet). Info only — no booking. */
async function fetchOsm(p: Place): Promise<OsmPlace[]> {
  const q = `[out:json][timeout:20];nwr["amenity"~"^(hospital|clinic|doctors)$"](around:3000,${p.lat},${p.lon});out center 80;`
  const res = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })
  if (!res.ok) throw new Error(`OpenStreetMap жауап бермеді (${res.status})`)
  const j = await res.json() as { elements: { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[] }
  return j.elements.flatMap((e) => {
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon, name = e.tags?.['name:kk'] ?? e.tags?.name
    if (lat == null || lon == null || !name) return []
    return [{ id: `${e.type}${e.id}`, name, type: OSM_TYPE[e.tags?.amenity ?? ''] ?? 'Медицина', lat, lon, km: Math.round(haversine(p, lat, lon) * 10) / 10 }]
  }).sort((a, b) => a.km - b.km)
}

export default function Clinics({ embedded = false }: { embedded?: boolean }) {
  const { user } = useAuth()
  const nav = useNavigate()
  const [city, setCity] = useState('almaty')
  const [place, setPlace] = useState<Place & { gps?: boolean }>(CITIES.almaty.places[0])
  const [specialty, setSpecialty] = useState('')
  const [specs, setSpecs] = useState<Specialty[]>([])
  const [list, setList] = useState<NearbyClinic[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [focusId, setFocusId] = useState<number | null>(null)   // map flies only after the user picks a clinic
  const [gpsBusy, setGpsBusy] = useState(false)
  const [osm, setOsm] = useState<{ state: 'off' | 'loading' | 'ok' | 'error'; items: OsmPlace[]; msg?: string }>({ state: 'off', items: [] })

  useEffect(() => { get<Specialty[]>('/specialties').then(setSpecs).catch(() => {}) }, [])
  useEffect(() => {
    setList(null); setErr(null)
    const qs = new URLSearchParams({ lat: String(place.lat), lon: String(place.lon), limit: '10' })
    if (specialty) qs.set('specialty', specialty)
    get<NearbyClinic[]>(`/clinics/nearby?${qs}`).then((r) => { setList(r); setSelected(r[0]?.id ?? null); setFocusId(null) }).catch((e) => setErr(errorText(e)))
  }, [place, specialty])
  useEffect(() => { setOsm((o) => o.state === 'off' ? o : { state: 'off', items: [] }) }, [place])

  function locate() {
    if (!navigator.geolocation) { setErr('Браузеріңіз геолокацияны қолдамайды — ауданды тізімнен таңдаңыз.'); return }
    setGpsBusy(true)
    navigator.geolocation.getCurrentPosition(
      (p) => { setGpsBusy(false); setPlace({ label: 'Сіздің орныңыз', lat: p.coords.latitude, lon: p.coords.longitude, gps: true }) },
      () => { setGpsBusy(false); setErr('Орныңызды анықтау мүмкін болмады (рұқсат берілмеді). Ауданды тізімнен таңдаңыз.') },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  async function loadOsm() {
    setOsm({ state: 'loading', items: [] })
    try { setOsm({ state: 'ok', items: await fetchOsm(place) }) } catch (e) { setOsm({ state: 'error', items: [], msg: (e as Error).message }) }
  }

  const book = (doctorId: number, spec: string) => {
    const target = `/patient/doctors?book=${doctorId}&specialty=${spec}`
    nav(user?.role === 'PATIENT' ? target : `/login?next=${encodeURIComponent(target)}`)
  }

  const pins = useMemo<Pin[]>(() => {
    const out: Pin[] = [{ id: 'me', kind: 'me', lat: place.lat, lon: place.lon, title: place.label, html: escapeHtml(place.label) }]
    for (const c of list ?? []) out.push({
      id: `c${c.id}`, kind: c.id === selected ? 'best' : 'partner', lat: c.lat, lon: c.lon, title: c.name, label: `${c.distanceKm} км`,
      html: `<b>${escapeHtml(c.name)}</b><br>${escapeHtml(c.address)}<br>${c.distanceKm} км`,
    })
    for (const o of osm.items.slice(0, 60)) out.push({ id: `o${o.id}`, kind: 'hospital', lat: o.lat, lon: o.lon, title: o.name, html: `<b>${escapeHtml(o.name)}</b><br>${escapeHtml(o.type)} · OpenStreetMap` })
    return out
  }, [place, list, selected, osm.items])
  const onPin = useCallback((id: string) => { if (id.startsWith('c')) { setSelected(Number(id.slice(1))); setFocusId(Number(id.slice(1))); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) } }, [])
  const sel = list?.find((c) => c.id === selected)

  const body = (
    <>
      <div className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[auto_1fr_1fr_1fr] lg:items-end">
        <button className="btn-primary !py-3" onClick={locate} disabled={gpsBusy}><Crosshair className="size-4" />{gpsBusy ? 'Анықталып жатыр…' : 'Менің орнымды анықтау'}</button>
        <div>
          <label className="label" htmlFor="city">Қала</label>
          <select id="city" className="input" value={city} onChange={(e) => { setCity(e.target.value); setPlace(CITIES[e.target.value].places[0]) }}>
            {Object.entries(CITIES).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="place">Аудан</label>
          <select id="place" className="input" value={place.gps ? '' : place.label} onChange={(e) => setPlace(CITIES[city].places.find((p) => p.label === e.target.value)!)}>
            {place.gps && <option value="">Сіздің орныңыз (GPS)</option>}
            {CITIES[city].places.map((p) => <option key={p.label}>{p.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="spec">Қандай маман керек?</label>
          <select id="spec" className="input" value={specialty} onChange={(e) => setSpecialty(e.target.value)}>
            <option value="">Кез келген</option>
            {specs.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
          </select>
        </div>
      </div>
      <ErrorBox msg={err} />

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        <div className="grid content-start gap-3 self-start lg:sticky lg:top-20">
          <div className="relative">
            <MapView center={[place.lat, place.lon]} zoom={13} pins={pins} height={560} onPinClick={onPin} focus={sel && focusId === sel.id ? [sel.lat, sel.lon] : null} />
            {sel && (
              <div className="absolute inset-x-3 bottom-3 z-[500] flex flex-wrap items-center gap-3 rounded-2xl bg-slate-100/90 p-3 shadow-lg backdrop-blur sm:inset-x-auto sm:left-3 sm:max-w-sm">
                <span className="grid size-10 place-items-center rounded-xl bg-brand-600 text-white"><Building2 className="size-5" /></span>
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{sel.name}</p><p className="text-xs text-slate-500">{sel.distanceKm} км · көлікпен ≈ {travel(sel.distanceKm).car} мин</p></div>
                <a className="btn-secondary btn-sm" target="_blank" rel="noreferrer"
                  href={`https://www.google.com/maps/dir/?api=1&origin=${place.lat},${place.lon}&destination=${sel.lat},${sel.lon}`}><Navigation className="size-3.5" />Маршрут</a>
              </div>
            )}
          </div>
          <div className="card flex flex-wrap items-center gap-3 p-4">
            <Globe2 className="size-5 text-brand-600" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Айналадағы барлық нақты медициналық нысандар</p>
              <p className="text-xs text-slate-500">OpenStreetMap дерекқорынан 3 км радиуста. Онлайн жазылу тек біздің желідегі емханаларға қолжетімді.</p>
            </div>
            {import.meta.env.VITE_DEMO
              ? <p className="w-full text-xs text-amber-700">Бұл демо сілтемеде жоқ: OpenStreetMap іздеуі тек сервері бар толық нұсқада істейді.</p>
              : osm.state === 'ok'
              ? <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-200">{osm.items.length} нысан табылды</Badge>
              : <button className="btn-secondary btn-sm" onClick={loadOsm} disabled={osm.state === 'loading'}>{osm.state === 'loading' ? 'Жүктеліп жатыр…' : 'Картаға шығару'}</button>}
            {osm.state === 'error' && <p className="w-full text-xs text-rose-600">{osm.msg}. Интернет байланысын тексеріп, қайталаңыз.</p>}
            {osm.state === 'ok' && osm.items.length > 0 && (
              <ul className="grid w-full gap-1 text-sm sm:grid-cols-2">
                {osm.items.slice(0, 8).map((o) => <li key={o.id} className="flex justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5"><span className="truncate">{o.name}</span><span className="shrink-0 text-xs text-slate-500">{o.type} · {o.km} км</span></li>)}
              </ul>
            )}
          </div>
        </div>

        <div className="grid content-start gap-3">
          <p className="text-sm text-slate-500">{place.label} маңындағы емханалар — <b className="text-ink">жақыннан алысқа</b></p>
          {!list && !err && <Spinner />}
          {list?.length === 0 && <Empty title="Емхана табылмады" />}
          {list?.map((c) => {
            const t = travel(c.distanceKm)
            return (
              <article key={c.id} id={`c${c.id}`} onClick={() => { setSelected(c.id); setFocusId(c.id) }}
                className={`card cursor-pointer p-4 transition ${c.id === selected ? 'ring-2 ring-brand-500' : 'hover:ring-1 hover:ring-brand-200'}`}>
                <div className="flex items-start gap-3">
                  <div className="grid w-14 shrink-0 place-items-center rounded-xl bg-brand-50 py-2 text-brand-700">
                    <span className="text-lg font-extrabold leading-none">{c.distanceKm}</span><span className="text-[10px] font-semibold">км</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><h3 className="font-bold">{c.name}</h3><Badge className={KIND[c.kind].cls}>{KIND[c.kind].label}</Badge></div>
                    <p className="mt-0.5 flex items-center gap-1 text-sm text-slate-600"><MapPin className="size-3.5 shrink-0" />{c.address}{c.district && `, ${c.district}`}</p>
                    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1"><Car className="size-3.5" />≈ {t.car} мин</span>
                      {c.distanceKm <= 4 && <span className="inline-flex items-center gap-1"><Footprints className="size-3.5" />≈ {t.walk} мин</span>}
                      <span className="inline-flex items-center gap-1"><Clock className="size-3.5" />{c.hours}</span>
                      {c.phone && <a href={`tel:${c.phone}`} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 hover:text-brand-700"><Phone className="size-3.5" />{c.phone}</a>}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-dashed border-slate-200 pt-3">
                  {c.nextFree ? (
                    <p className="min-w-0 flex-1 text-sm"><span className="text-slate-500">Ең ерте бос уақыт: </span><b>{fmtWhen(c.nextFree.at)}</b>
                      <span className="block truncate text-xs text-slate-500"><Stethoscope className="mr-1 inline size-3.5" />{c.nextFree.specialtyName} · {c.nextFree.doctorName}</span></p>
                  ) : <p className="flex-1 text-sm text-slate-500">{specialty && !c.hasSpecialty ? 'Бұл маман мұнда қабылдамайды' : '14 күнде бос орын жоқ'}</p>}
                  <a className="btn-ghost btn-sm" target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}
                    href={`https://www.google.com/maps/dir/?api=1&origin=${place.lat},${place.lon}&destination=${c.lat},${c.lon}`}><Navigation className="size-3.5" />Маршрут</a>
                  <button className="btn-primary btn-sm" disabled={!c.nextFree} onClick={(e) => { e.stopPropagation(); if (c.nextFree) book(c.nextFree.doctorId, c.nextFree.specialty) }}>Жазылу</button>
                </div>
              </article>
            )
          })}
          <p className="text-xs text-slate-400">Желідегі емханалар — демо деректер (ойдан шығарылған атаулар). Уақыт — шамамен есеп.</p>
        </div>
      </div>
    </>
  )

  if (embedded) return (<><PageHeader title="Жақын емханалар" subtitle="Орныңызды анықтаңыз немесе ауданды таңдаңыз — ең жақын және ең ерте қабылдайтын емхананы көрсетеміз" />{body}</>)

  return (
    <div className="relative min-h-screen bg-gradient-to-b from-brand-50 via-slate-50 to-slate-50">
      <div className="bg-mountains pointer-events-none absolute inset-x-0 bottom-0 h-80 opacity-40" aria-hidden />
      <header className="sticky top-0 z-[1000] border-b border-slate-200/60 bg-slate-50/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 text-lg font-bold"><Logo />AI Емхана</Link>
          {user ? <Link to={homeFor(user.role)} className="btn-primary ml-auto">Кабинетім<ArrowRight className="size-4" /></Link>
            : <div className="ml-auto flex gap-2"><Link to="/login" className="btn-secondary">Кіру</Link><Link to="/register" className="btn-primary">Тіркелу</Link></div>}
        </div>
      </header>
      <main className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Жақын емхананы табыңыз</h1>
        <p className="mb-6 mt-2 max-w-2xl text-slate-600">Орныңызды анықтаңыз немесе ауданды таңдаңыз. Жүйе емханаларды қашықтығы бойынша сұрыптап, әрқайсысындағы ең ерте бос уақытты көрсетеді.</p>
        {body}
      </main>
    </div>
  )
}
