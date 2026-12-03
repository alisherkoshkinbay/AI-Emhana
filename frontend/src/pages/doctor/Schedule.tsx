import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Card, Empty, PageHeader, Spinner, useAsync } from '../../components/ui'
import { get } from '../../lib/api'
import { fmtDate, fmtDayName, isoDay } from '../../lib/format'
import { ApptRow, type DocAppt } from './shared'

export default function Schedule() {
  const [offset, setOffset] = useState(0)
  const from = new Date(); from.setDate(from.getDate() + offset * 7)
  const to = new Date(from); to.setDate(to.getDate() + 7)
  const { data, loading, reload } = useAsync(() => get<DocAppt[]>(`/doctor/schedule?from=${isoDay(from)}&to=${isoDay(to)}`), [offset])
  const [showCancelled, setShowCancelled] = useState(false)
  const rows = (data ?? []).filter((a) => showCancelled || a.status !== 'CANCELLED')
  const days = [...new Set(rows.map((a) => a.startAt.slice(0, 10)))]

  return (
    <>
      <PageHeader title="Қабылдау кестесі" subtitle={`${fmtDate(isoDay(from))} — ${fmtDate(isoDay(new Date(to.getTime() - 864e5)))}`}
        actions={<>
          <button className="btn-secondary" onClick={() => setOffset((o) => o - 1)} aria-label="Алдыңғы апта"><ChevronLeft className="size-4" /></button>
          <button className="btn-secondary" onClick={() => setOffset(0)}>Осы апта</button>
          <button className="btn-secondary" onClick={() => setOffset((o) => o + 1)} aria-label="Келесі апта"><ChevronRight className="size-4" /></button>
        </>} />
      <label className="mb-4 inline-flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} className="size-4 accent-brand-600" />Болдырылмағандарды көрсету</label>
      {loading ? <Spinner /> : days.length === 0 ? <Empty title="Бұл аптада қабылдау жоқ" /> : (
        <div className="grid gap-5">
          {days.map((d) => (
            <Card key={d} className="p-5">
              <h2 className="mb-3 font-bold">{fmtDayName(d)}, {fmtDate(d)} <span className="text-sm font-normal text-slate-500">({rows.filter((a) => a.startAt.startsWith(d)).length} қабылдау)</span></h2>
              <ul className="grid gap-2">{rows.filter((a) => a.startAt.startsWith(d)).map((a) => <ApptRow key={a.id} a={a} onChange={reload} />)}</ul>
            </Card>
          ))}
        </div>
      )}
    </>
  )
}
