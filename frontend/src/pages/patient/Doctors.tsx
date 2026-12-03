import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Briefcase, CalendarCheck, MapPin, Search } from 'lucide-react'
import SlotPicker from '../../components/SlotPicker'
import { Card, Empty, ErrorBox, PageHeader, Spinner, useAsync } from '../../components/ui'
import { get, type DoctorCard, type Region, type Specialty } from '../../lib/api'
import { fmtWhen } from '../../lib/format'

/** Doctor list with search and filters; ?book=<id> opens the booking dialog directly (from the landing triage). */
export default function Doctors() {
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(params.get('q') ?? '')
  const specialty = params.get('specialty') ?? ''
  const region = params.get('region') ?? ''
  const { data: specs } = useAsync(() => get<Specialty[]>('/specialties'))
  const { data: regions } = useAsync(() => get<Region[]>('/regions'))
  const query = new URLSearchParams({ ...(params.get('q') ? { q: params.get('q')! } : {}), ...(specialty ? { specialty } : {}), ...(region ? { region } : {}) }).toString()
  const { data, loading, error, reload } = useAsync(() => get<DoctorCard[]>(`/doctors${query ? `?${query}` : ''}`), [query])
  const [booking, setBooking] = useState<DoctorCard | null>(null)

  useEffect(() => { setQ(params.get('q') ?? '') }, [params])
  useEffect(() => {
    const id = Number(params.get('book'))
    if (id && data) { const d = data.find((x) => x.id === id); if (d) setBooking(d) }
  }, [data, params])

  const setParam = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); p.delete('book'); setParams(p) }

  return (
    <>
      <PageHeader title="Дәрігерлер" subtitle="Мамандығы, өңірі немесе аты бойынша іздеп, бос уақытқа жазылыңыз" />
      <Card className="mb-6 grid gap-3 p-4 md:grid-cols-[1fr_14rem_14rem_auto]">
        <form className="relative" onSubmit={(e) => { e.preventDefault(); setParam('q', q.trim()) }}>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Дәрігердің аты немесе емхана" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Іздеу" />
        </form>
        <select className="input" value={specialty} onChange={(e) => setParam('specialty', e.target.value)} aria-label="Мамандық">
          <option value="">Барлық мамандықтар</option>
          {specs?.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
        </select>
        <select className="input" value={region} onChange={(e) => setParam('region', e.target.value)} aria-label="Өңір">
          <option value="">Барлық өңірлер</option>
          {regions?.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
        </select>
        <button className="btn-secondary" onClick={() => { setQ(''); setParams({}) }}>Тазалау</button>
      </Card>

      <ErrorBox msg={error} />
      {loading ? <Spinner /> : !data?.length ? <Empty title="Дәрігер табылмады" text="Сүзгілерді өзгертіп көріңіз." /> : (
        <>
          <p className="mb-3 text-sm text-slate-500">{data.length} дәрігер табылды</p>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.map((d) => (
              <Card key={d.id} className="flex flex-col p-5">
                <div className="flex items-start gap-3">
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-100 to-brand-200 font-bold text-brand-700">{d.fullName.split(' ').map((p) => p[0]).join('').slice(0, 2)}</span>
                  <div className="min-w-0">
                    <p className="font-bold">{d.fullName}</p>
                    <p className="text-sm font-medium text-brand-600">{d.specialtyName}</p>
                  </div>
                </div>
                <div className="mt-4 grid gap-1.5 text-sm text-slate-600">
                  <p className="flex items-center gap-2"><MapPin className="size-4 text-slate-400" />{d.clinic.name}, {d.room}-кабинет</p>
                  <p className="flex items-center gap-2"><Briefcase className="size-4 text-slate-400" />{d.experienceYears} жыл тәжірибе</p>
                  <p className="flex items-center gap-2"><CalendarCheck className="size-4 text-slate-400" />{d.nextFreeSlot ? <>Ең жақын: <b className="text-ink">{fmtWhen(d.nextFreeSlot)}</b></> : '14 күнде бос орын жоқ'}</p>
                </div>
                <button className="btn-primary mt-5" disabled={!d.nextFreeSlot} onClick={() => setBooking(d)}>Жазылу</button>
              </Card>
            ))}
          </div>
        </>
      )}
      {booking && (
        <SlotPicker open onClose={() => { setBooking(null); if (params.get('book')) setParam('book', '') }} onDone={reload}
          doctor={{ id: booking.id, fullName: booking.fullName, specialtyName: booking.specialtyName, clinicName: booking.clinic.name, nextFreeSlot: booking.nextFreeSlot }} />
      )}
    </>
  )
}
