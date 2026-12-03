import { AlertTriangle, Droplet, Eye, HeartPulse, Pill, Stethoscope } from 'lucide-react'
import { Card, Empty, ErrorBox, PageHeader, Spinner, useAsync } from '../../components/ui'
import { get, type MedicalRecord, type PatientProfile } from '../../lib/api'
import { fmtDate, fmtTime } from '../../lib/format'

/** Medical card: health summary + every doctor's conclusion in a timeline. */
export default function Records() {
  const profile = useAsync(() => get<PatientProfile>('/patient/profile'))
  const records = useAsync(() => get<MedicalRecord[]>('/patient/records'))
  const access = useAsync(() => get<{ id: number; actorName: string; role: string; actionName: string; createdAt: string }[]>('/patient/access-log'))
  const p = profile.data
  return (
    <>
      <PageHeader title="Медициналық карта" subtitle="Диагноздар, дәрігер қорытындылары және тағайындаулар" />
      {p && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5"><p className="text-sm text-slate-500">Пациент</p><p className="mt-1 font-bold">{p.fullName}</p><p className="text-sm text-slate-500">{p.age != null ? `${p.age} жас` : 'Жасы көрсетілмеген'}{p.gender ? `, ${p.gender === 'female' ? 'әйел' : 'ер'}` : ''}</p></Card>
          <Card className="p-5"><p className="flex items-center gap-1.5 text-sm text-slate-500"><Droplet className="size-4 text-rose-500" />Қан тобы</p><p className="mt-1 text-xl font-bold">{p.bloodType ?? '—'}</p></Card>
          <Card className="p-5"><p className="flex items-center gap-1.5 text-sm text-slate-500"><AlertTriangle className="size-4 text-amber-500" />Аллергия</p><p className="mt-1 font-semibold">{p.allergies || 'Жоқ'}</p></Card>
          <Card className="p-5"><p className="flex items-center gap-1.5 text-sm text-slate-500"><HeartPulse className="size-4 text-brand-600" />Созылмалы аурулар</p><p className="mt-1 font-semibold">{p.chronicConditions || 'Жоқ'}</p></Card>
        </div>
      )}
      <ErrorBox msg={records.error} />
      {records.loading ? <Spinner /> : !records.data?.length ? <Empty title="Жазба әлі жоқ" text="Дәрігер қабылдаудан кейін қорытынды жазғанда, ол осында пайда болады." /> : (
        <ol className="relative grid gap-4 border-l-2 border-brand-100 pl-6">
          {records.data.map((r) => (
            <li key={r.id} className="relative">
              <span className="absolute -left-[33px] top-5 grid size-4 place-items-center rounded-full bg-brand-600 ring-4 ring-brand-100" />
              <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{fmtDate(r.createdAt)}, {fmtTime(r.createdAt)}</p>
                    <p className="mt-1 text-lg font-bold">{r.diagnosis}</p>
                  </div>
                  <p className="flex items-center gap-1.5 text-sm text-slate-600"><Stethoscope className="size-4 text-brand-600" />{r.doctorName}, {r.specialtyName?.toLowerCase()}</p>
                </div>
                <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
                  {r.complaints && <div><dt className="text-xs font-semibold text-slate-500">Шағымдар</dt><dd>{r.complaints}</dd></div>}
                  {r.conclusion && <div><dt className="text-xs font-semibold text-slate-500">Дәрігер қорытындысы</dt><dd>{r.conclusion}</dd></div>}
                  {r.prescription && <div><dt className="flex items-center gap-1 text-xs font-semibold text-slate-500"><Pill className="size-3.5" />Тағайындау</dt><dd>{r.prescription}</dd></div>}
                </dl>
              </Card>
            </li>
          ))}
        </ol>
      )}
      {access.data && access.data.length > 0 && (
        <Card className="mt-6 p-5">
          <p className="flex items-center gap-2 font-bold"><Eye className="size-5 text-brand-600" />Картамды кім ашты</p>
          <p className="mt-1 text-sm text-slate-500">Медициналық деректеріңізді ашқан не өзгерткен әр қызметкер осында көрінеді.</p>
          <ul className="mt-3 grid gap-1.5 text-sm">{access.data.slice(0, 10).map((a) => (
            <li key={a.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2"><span><b>{a.actorName}</b> — {a.actionName.toLowerCase()}</span><span className="text-slate-500">{fmtDate(a.createdAt)}, {fmtTime(a.createdAt)}</span></li>
          ))}</ul>
        </Card>
      )}
    </>
  )
}
