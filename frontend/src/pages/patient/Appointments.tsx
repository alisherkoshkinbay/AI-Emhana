import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarClock, MapPin, XCircle } from 'lucide-react'
import SlotPicker from '../../components/SlotPicker'
import { Badge, Card, Empty, ErrorBox, Modal, PageHeader, Spinner, Tabs, toast, useAsync } from '../../components/ui'
import { errorText, get, post, type Appointment } from '../../lib/api'
import { STATUS, fmtDayName, fmtDateShort, fmtTime, nowLocal } from '../../lib/format'

type Tab = 'upcoming' | 'history' | 'all'

export default function Appointments() {
  const { data, loading, error, reload } = useAsync(() => get<Appointment[]>('/patient/appointments'))
  const [tab, setTab] = useState<Tab>('upcoming')
  const [moving, setMoving] = useState<Appointment | null>(null)
  const [cancelling, setCancelling] = useState<Appointment | null>(null)
  const [reason, setReason] = useState('')
  const [err, setErr] = useState<string | null>(null)

  const nowIso = nowLocal()
  const active = (a: Appointment) => (a.status === 'BOOKED' || a.status === 'CONFIRMED') && a.startAt.slice(0, 16) >= nowIso
  const list = (data ?? []).filter((a) => (tab === 'upcoming' ? active(a) : tab === 'history' ? !active(a) : true))
  const shown = tab === 'upcoming' ? [...list].reverse() : list

  async function cancel() {
    if (!cancelling) return
    setErr(null)
    try { await post(`/patient/appointments/${cancelling.id}/cancel`, { reason }); toast('Қабылдау болдырылмады'); setCancelling(null); setReason(''); reload() }
    catch (e) { setErr(errorText(e)) }
  }

  return (
    <>
      <PageHeader title="Жазылуларым" subtitle="Алдағы қабылдаулар және толық тарих" actions={<Link to="/patient/doctors" className="btn-primary">Жаңа жазылу</Link>} />
      <div className="mb-4"><Tabs<Tab> value={tab} onChange={setTab} items={[
        { value: 'upcoming', label: 'Алдағы', count: (data ?? []).filter(active).length },
        { value: 'history', label: 'Тарих', count: (data ?? []).filter((a) => !active(a)).length },
        { value: 'all', label: 'Барлығы', count: data?.length },
      ]} /></div>
      <ErrorBox msg={error} />
      {loading ? <Spinner /> : shown.length === 0 ? <Empty title={tab === 'upcoming' ? 'Алдағы жазылу жоқ' : 'Тарих бос'} action={<Link to="/patient/doctors" className="btn-primary">Дәрігерге жазылу</Link>} /> : (
        <div className="grid gap-3">
          {shown.map((a) => (
            <Card key={a.id} className="flex flex-wrap items-center gap-4 p-4 sm:p-5">
              <div className="grid w-20 shrink-0 place-items-center rounded-2xl bg-brand-50 py-2 text-center">
                <span className="text-xl font-bold text-brand-700">{fmtTime(a.startAt)}</span>
                <span className="text-xs text-slate-500">{fmtDateShort(a.startAt)}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold">{a.doctor.specialtyName} <span className="font-normal text-slate-500">({fmtDayName(a.startAt).toLowerCase()})</span></p>
                <p className="text-sm">{a.doctor.fullName}</p>
                <p className="flex items-center gap-1 text-xs text-slate-500"><MapPin className="size-3.5" />{a.clinic.name}, {a.clinic.address}, {a.doctor.room}-кабинет</p>
                {a.reason && <p className="mt-1 text-xs text-slate-500">Себеп: {a.reason}</p>}
                {a.cancelReason && a.status === 'CANCELLED' && <p className="mt-1 text-xs text-slate-500">Болдырмау себебі: {a.cancelReason}</p>}
              </div>
              <div className="flex flex-col items-end gap-2">
                <Badge className={STATUS[a.status].cls}>{STATUS[a.status].label}</Badge>
                {active(a) && (
                  <div className="flex gap-2">
                    <button className="btn-secondary btn-sm" onClick={() => setMoving(a)}><CalendarClock className="size-3.5" />Ауыстыру</button>
                    <button className="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" onClick={() => setCancelling(a)}><XCircle className="size-3.5" />Болдырмау</button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
      {moving && <SlotPicker open appointmentId={moving.id} onClose={() => setMoving(null)} onDone={reload}
        doctor={{ id: moving.doctor.id, fullName: moving.doctor.fullName, specialtyName: moving.doctor.specialtyName, clinicName: moving.clinic.name }} />}
      <Modal open={!!cancelling} onClose={() => setCancelling(null)} title="Қабылдауды болдырмау">
        <p className="text-sm text-slate-600">{cancelling && `${cancelling.doctor.fullName}, ${fmtDateShort(cancelling.startAt)} ${fmtTime(cancelling.startAt)}. Уақыт басқа пациенттерге босайды.`}</p>
        <label className="label mt-4" htmlFor="cr">Себебі <span className="font-normal text-slate-400">(міндетті емес)</span></label>
        <input id="cr" className="input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
        <div className="mt-3"><ErrorBox msg={err} /></div>
        <div className="mt-5 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setCancelling(null)}>Артқа</button><button className="btn-danger" onClick={cancel}>Болдырмау</button></div>
      </Modal>
    </>
  )
}
