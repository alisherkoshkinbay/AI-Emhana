import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { Card, Empty, ErrorBox, PageHeader, Spinner, toast, useAsync } from '../../components/ui'
import { errorText, get, patch, type ApptStatus, type Urgency } from '../../lib/api'
import { STATUS, URGENCY, fmtDate, fmtTime } from '../../lib/format'

interface Row { id: number; startAt: string; status: ApptStatus; reason: string; urgency: Urgency; patient: { fullName: string }; doctor: { fullName: string; specialtyName: string }; clinicName: string }

export default function AdminAppointments() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? '', date = params.get('date') ?? '', q = params.get('q') ?? ''
  const [text, setText] = useState(q)
  useEffect(() => setText(q), [q])
  const qs = new URLSearchParams({ ...(status ? { status } : {}), ...(date ? { date } : {}), ...(q ? { q } : {}) }).toString()
  const { data, loading, error, reload } = useAsync(() => get<Row[]>(`/admin/appointments?${qs}`), [qs])
  const setParam = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p) }

  async function change(id: number, s: ApptStatus) {
    try { await patch(`/admin/appointments/${id}`, { status: s }); toast(`Мәртебе өзгерді: ${STATUS[s].label}`); reload() } catch (e) { toast(errorText(e), 'err') }
  }

  return (
    <>
      <PageHeader title="Қабылдаулар" subtitle="Барлық емханалар бойынша бақылау (соңғы 200)" />
      <Card className="mb-4 grid gap-3 p-4 md:grid-cols-[1fr_12rem_12rem_auto]">
        <form className="relative" onSubmit={(e) => { e.preventDefault(); setParam('q', text.trim()) }}>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Пациент немесе дәрігер аты" value={text} onChange={(e) => setText(e.target.value)} aria-label="Іздеу" />
        </form>
        <select className="input" value={status} onChange={(e) => setParam('status', e.target.value)} aria-label="Мәртебе">
          <option value="">Барлық мәртебе</option>{(Object.keys(STATUS) as ApptStatus[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
        </select>
        <input type="date" className="input" value={date} onChange={(e) => setParam('date', e.target.value)} aria-label="Күні" />
        <button className="btn-secondary" onClick={() => setParams({})}>Тазалау</button>
      </Card>
      <ErrorBox msg={error} />
      {loading ? <Spinner /> : !data?.length ? <Empty title="Қабылдау табылмады" /> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[860px]">
            <thead className="bg-slate-50"><tr><th className="table-head">Уақыты</th><th className="table-head">Пациент</th><th className="table-head">Дәрігер</th><th className="table-head">Емхана</th><th className="table-head">Шұғылдық</th><th className="table-head">Мәртебе</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50/60">
                  <td className="table-cell whitespace-nowrap"><b>{fmtTime(a.startAt)}</b> <span className="text-slate-500">{fmtDate(a.startAt)}</span></td>
                  <td className="table-cell font-medium">{a.patient.fullName}</td>
                  <td className="table-cell"><span className="block">{a.doctor.fullName}</span><span className="text-xs text-slate-500">{a.doctor.specialtyName}</span></td>
                  <td className="table-cell text-slate-500">{a.clinicName}</td>
                  <td className="table-cell"><span className="inline-flex items-center gap-1.5 text-xs"><span className={`size-2 rounded-full ${URGENCY[a.urgency].dot}`} />{URGENCY[a.urgency].label}</span></td>
                  <td className="table-cell">
                    <select className={`rounded-lg border-0 px-2 py-1 text-xs font-semibold ring-1 ring-inset ${STATUS[a.status].cls}`} value={a.status} onChange={(e) => change(a.id, e.target.value as ApptStatus)} aria-label="Мәртебені өзгерту">
                      {(Object.keys(STATUS) as ApptStatus[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  )
}
