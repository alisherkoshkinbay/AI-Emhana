import { Link } from 'react-router-dom'
import { Check, CheckCheck, UserX, XCircle } from 'lucide-react'
import { Badge, toast } from '../../components/ui'
import { errorText, patch, type ApptStatus, type Urgency } from '../../lib/api'
import { STATUS, URGENCY, fmtTime } from '../../lib/format'

export interface DocAppt {
  id: number; startAt: string; endAt: string; status: ApptStatus; reason: string; urgency: Urgency
  patient: { id: number; fullName: string; birthDate: string | null; phone: string | null }
}

export async function setStatus(id: number, status: ApptStatus, after: () => void) {
  try { await patch(`/doctor/appointments/${id}/status`, { status }); toast(`Мәртебе: ${STATUS[status].label}`); after() }
  catch (e) { toast(errorText(e), 'err') }
}

/** One appointment row with the status actions a doctor can take. */
export function ApptRow({ a, onChange }: { a: DocAppt; onChange: () => void }) {
  const open = a.status === 'BOOKED' || a.status === 'CONFIRMED'
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 p-3 hover:bg-slate-50/60">
      <span className="w-14 text-lg font-bold tabular-nums">{fmtTime(a.startAt)}</span>
      <span className={`size-2.5 shrink-0 rounded-full ${URGENCY[a.urgency].dot}`} title={URGENCY[a.urgency].label} />
      <div className="min-w-0 flex-1">
        <Link to={`/doctor/patients/${a.patient.id}`} className="font-semibold hover:text-brand-600">{a.patient.fullName}</Link>
        <p className="truncate text-xs text-slate-500">{a.reason || 'Себеп көрсетілмеген'}</p>
      </div>
      <Badge className={STATUS[a.status].cls}>{STATUS[a.status].label}</Badge>
      {open && (
        <div className="flex flex-wrap gap-1.5">
          {a.status === 'BOOKED' && <button className="btn-secondary btn-sm" onClick={() => setStatus(a.id, 'CONFIRMED', onChange)}><Check className="size-3.5" />Растау</button>}
          <Link to={`/doctor/patients/${a.patient.id}?record=${a.id}`} className="btn-primary btn-sm"><CheckCheck className="size-3.5" />Қабылдау</Link>
          <button className="btn-ghost btn-sm" onClick={() => setStatus(a.id, 'NO_SHOW', onChange)} title="Келмеді"><UserX className="size-3.5" /></button>
          <button className="btn-ghost btn-sm text-rose-600" onClick={() => setStatus(a.id, 'CANCELLED', onChange)} title="Болдырмау"><XCircle className="size-3.5" /></button>
        </div>
      )}
    </li>
  )
}
