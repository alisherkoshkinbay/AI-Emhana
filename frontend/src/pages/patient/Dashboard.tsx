import { Link } from 'react-router-dom'
import { ArrowRight, Bot, CalendarCheck, ClipboardList, FlaskConical, MapPin, Stethoscope } from 'lucide-react'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Badge, Card, Empty, PageHeader, Spinner, StatCard, useAsync } from '../../components/ui'
import { get, type Appointment, type LabResult } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { LAB_STATUS, STATUS, fmtDateShort, fmtWhen } from '../../lib/format'

interface Dash {
  nextAppointment: Appointment | null; upcomingCount: number; completedCount: number; recordsCount: number
  labsOutOfRange: number; latestLabs: LabResult[]; unreadNotifications: number; visitsByMonth: { month: string; count: number }[]
}

export default function PatientDashboard() {
  const { user } = useAuth()
  const { data, loading } = useAsync(() => get<Dash>('/patient/dashboard'))
  if (loading || !data) return <Spinner />
  const a = data.nextAppointment
  return (
    <>
      <PageHeader title={`Сәлеметсіз бе, ${user?.fullName.split(' ')[0]}!`} subtitle="Денсаулығыңыздың қысқаша көрінісі" actions={<Link to="/patient/doctors" className="btn-primary"><Stethoscope className="size-4" />Дәрігерге жазылу</Link>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={<CalendarCheck className="size-5" />} label="Келесі қабылдау" value={a ? fmtDateShort(a.startAt) : '—'} hint={a ? `${a.startAt.slice(11, 16)}, ${a.doctor.specialtyName}` : 'Жазылу жоқ'} />
        <StatCard icon={<ClipboardList className="size-5" />} label="Медициналық жазбалар" value={data.recordsCount} hint={`${data.completedCount} аяқталған қабылдау`} tone="indigo" />
        <StatCard icon={<FlaskConical className="size-5" />} label="Нормадан тыс талдау" value={data.labsOutOfRange} hint="соңғы нәтижелер бойынша" tone={data.labsOutOfRange ? 'amber' : 'emerald'} />
        <StatCard icon={<CalendarCheck className="size-5" />} label="Алдағы жазылулар" value={data.upcomingCount} hint={`${data.unreadNotifications} оқылмаған хабарлама`} tone="emerald" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="p-6 lg:col-span-2">
          <div className="flex items-center justify-between"><h2 className="font-bold">Келесі қабылдау</h2><Link to="/patient/appointments" className="text-sm font-semibold text-brand-600">Барлығы</Link></div>
          {a ? (
            <div className="mt-4 flex flex-wrap items-center gap-5 rounded-2xl bg-[linear-gradient(180deg,#6b9bff,#3a6ff2_55%,#2c5ee0)] shadow-[inset_0_1px_0_rgb(255_255_255/.4),0_6px_0_#1b3b9e,0_18px_30px_-12px_rgb(58_111_242/.6)] p-5 text-white">
              <div className="grid size-16 place-items-center rounded-2xl bg-white/15 text-center"><span className="text-2xl font-bold leading-none">{a.startAt.slice(8, 10)}</span><span className="text-[11px]">{fmtDateShort(a.startAt).split(' ')[1]}</span></div>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold">{fmtWhen(a.startAt)}</p>
                <p className="text-brand-100">{a.doctor.fullName}, {a.doctor.specialtyName.toLowerCase()}</p>
                <p className="flex items-center gap-1 text-sm text-brand-100"><MapPin className="size-3.5" />{a.clinic.name}, {a.doctor.room}-кабинет</p>
              </div>
              <Badge className="bg-white/15 text-white ring-white/30">{STATUS[a.status].label}</Badge>
            </div>
          ) : <div className="mt-4"><Empty title="Алдағы қабылдау жоқ" text="Дәрігерді тауып, ыңғайлы уақытқа жазылыңыз." action={<Link to="/patient/doctors" className="btn-primary">Дәрігер табу</Link>} /></div>}
          <h3 className="mt-6 text-sm font-semibold text-slate-500">Аяқталған қабылдаулар, айлар бойынша</h3>
          <div className="mt-2 h-40">
            {data.visitsByMonth.length ? (
              <ResponsiveContainer><BarChart data={data.visitsByMonth}><XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={12} /><YAxis allowDecimals={false} width={24} tickLine={false} axisLine={false} fontSize={12} /><Tooltip /><Bar dataKey="count" name="Қабылдау" fill="#2563eb" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer>
            ) : <p className="text-sm text-slate-500">Әзірге дерек жоқ</p>}
          </div>
        </Card>

        <div className="grid content-start gap-6">
          <Card className="overflow-hidden">
            <div className="bg-gradient-to-br from-brand-50 to-slate-100 p-6">
              <span className="grid size-11 place-items-center rounded-xl bg-brand-600 text-white"><Bot className="size-5" /></span>
              <h2 className="mt-3 font-bold">AI денсаулық көмекшісі</h2>
              <p className="mt-1 text-sm text-slate-600">Белгілеріңізді жазыңыз немесе талдау терминін сұраңыз.</p>
              <Link to="/patient/assistant" className="btn-primary mt-4">Сұрақ қою<ArrowRight className="size-4" /></Link>
            </div>
          </Card>
          <Card className="p-6">
            <div className="flex items-center justify-between"><h2 className="font-bold">Соңғы талдаулар</h2><Link to="/patient/labs" className="text-sm font-semibold text-brand-600">Барлығы</Link></div>
            <ul className="mt-3 divide-y divide-slate-100">
              {data.latestLabs.length === 0 && <li className="py-3 text-sm text-slate-500">Нәтиже жоқ</li>}
              {data.latestLabs.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span>{l.testName}</span>
                  <span className="flex items-center gap-2"><b className="tabular-nums">{l.value}</b><span className="text-xs text-slate-500">{l.unit}</span><Badge className={LAB_STATUS[l.status].cls}>{LAB_STATUS[l.status].label}</Badge></span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  )
}
