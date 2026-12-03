import { useEffect, useMemo, useState } from 'react'
import { CalendarCheck } from 'lucide-react'
import { ErrorBox, Modal, Spinner, toast } from './ui'
import { errorText, get, patch, post } from '../lib/api'
import { DAYS_SHORT, fmtTime, fmtWhen, isoDay, parse } from '../lib/format'

interface Props {
  open: boolean
  onClose: () => void
  onDone: () => void
  doctor: { id: number; fullName: string; specialtyName: string; clinicName?: string; nextFreeSlot?: string | null }
  /** reschedule an existing appointment instead of creating a new one */
  appointmentId?: number
  defaultReason?: string
}

/** Pick a day and a free slot, then book (POST) or reschedule (PATCH). */
export default function SlotPicker({ open, onClose, onDone, doctor, appointmentId, defaultReason = '' }: Props) {
  const days = useMemo(() => {
    const out: string[] = []
    for (let i = 0; out.length < 10 && i < 14; i++) { const d = new Date(Date.now() + i * 864e5); if (d.getDay() !== 0) out.push(isoDay(d)) }
    return out
  }, [])
  const [day, setDay] = useState(days[0])
  const [slots, setSlots] = useState<string[] | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [reason, setReason] = useState(defaultReason)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (open) { setDay(doctor.nextFreeSlot?.slice(0, 10) && days.includes(doctor.nextFreeSlot.slice(0, 10)) ? doctor.nextFreeSlot.slice(0, 10) : days[0]); setErr(null); setReason(defaultReason) } }, [open, doctor.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return
    setSlots(null); setPicked(null)
    get<{ slots: string[] }>(`/doctors/${doctor.id}/slots?date=${day}`).then((r) => setSlots(r.slots)).catch((e) => setErr(errorText(e)))
  }, [open, day, doctor.id])

  async function confirm() {
    if (!picked) return
    setBusy(true); setErr(null)
    try {
      if (appointmentId) await patch(`/patient/appointments/${appointmentId}`, { startAt: picked.slice(0, 16) })
      else await post('/patient/appointments', { doctorId: doctor.id, startAt: picked.slice(0, 16), reason })
      toast(appointmentId ? `Уақыт ауыстырылды: ${fmtWhen(picked)}` : `Жазылдыңыз: ${fmtWhen(picked)}`)
      onDone(); onClose()
    } catch (e) {
      setErr(errorText(e))
      get<{ slots: string[] }>(`/doctors/${doctor.id}/slots?date=${day}`).then((r) => setSlots(r.slots)).catch(() => {})
    } finally { setBusy(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title={appointmentId ? 'Уақытты ауыстыру' : 'Қабылдауға жазылу'} wide>
      <div className="rounded-2xl bg-brand-50 p-4">
        <p className="font-semibold">{doctor.fullName}</p>
        <p className="text-sm text-slate-600">{doctor.specialtyName}{doctor.clinicName ? `, ${doctor.clinicName}` : ''}</p>
      </div>
      <p className="label mt-5">Күн</p>
      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Күн">
        {days.map((d) => (
          <button key={d} role="tab" aria-selected={d === day} onClick={() => setDay(d)}
            className={`grid min-w-14 place-items-center rounded-xl border px-2 py-2 text-center transition ${d === day ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-slate-100 hover:border-brand-500'}`}>
            <span className={`text-[11px] ${d === day ? 'text-brand-100' : 'text-slate-500'}`}>{DAYS_SHORT[parse(d).getDay()]}</span>
            <span className="text-lg font-bold">{parse(d).getDate()}</span>
          </button>
        ))}
      </div>
      <p className="label mt-5">Уақыт</p>
      {slots === null ? <Spinner /> : slots.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Бұл күні бос уақыт жоқ. Басқа күнді таңдаңыз.</p> : (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {slots.map((s) => (
            <button key={s} onClick={() => setPicked(s)} className={`rounded-lg border py-2 text-sm font-semibold tabular-nums transition ${picked === s ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 hover:border-brand-500 hover:bg-brand-50'}`}>{fmtTime(s)}</button>
          ))}
        </div>
      )}
      {!appointmentId && (
        <div className="mt-5"><label className="label" htmlFor="reason">Шағым / себеп <span className="font-normal text-slate-400">(міндетті емес)</span></label>
          <textarea id="reason" className="input min-h-20" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Мысалы: 3 күннен бері тамақ ауырады" /></div>
      )}
      <div className="mt-4"><ErrorBox msg={err} /></div>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-secondary" onClick={onClose}>Бас тарту</button>
        <button className="btn-primary" disabled={!picked || busy} onClick={confirm}><CalendarCheck className="size-4" />{picked ? `${fmtTime(picked)} — растау` : 'Уақытты таңдаңыз'}</button>
      </div>
    </Modal>
  )
}
