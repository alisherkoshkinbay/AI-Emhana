import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { LabResult } from '../lib/api'
import { fmtDateShort } from '../lib/format'

/** Trend of one lab test over time; the green band is the reference (normal) range. */
export default function LabChart({ items }: { items: LabResult[] }) {
  if (!items.length) return null
  const sorted = [...items].sort((a, b) => a.takenAt.localeCompare(b.takenAt))
  const { refMin, refMax, unit } = sorted[0]
  const values = sorted.map((l) => l.value)
  const lo = Math.min(refMin, ...values), hi = Math.max(refMax, ...values)
  const pad = (hi - lo) * 0.2 || 1
  const data = sorted.map((l) => ({ date: fmtDateShort(l.takenAt), value: l.value }))
  return (
    <div className="h-56">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -8 }}>
          <CartesianGrid stroke="#eef2f7" vertical={false} />
          <ReferenceArea y1={refMin} y2={refMax} fill="#10b981" fillOpacity={0.08} />
          <XAxis dataKey="date" fontSize={12} tickLine={false} axisLine={false} />
          <YAxis domain={[Math.floor(lo - pad), Math.ceil(hi + pad)]} fontSize={12} tickLine={false} axisLine={false} width={44} />
          <Tooltip formatter={(v) => [`${v} ${unit}`, 'Мәні']} />
          <Line type="monotone" dataKey="value" stroke="#2563eb" strokeWidth={2.5} dot={{ r: 4, fill: '#2563eb' }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
