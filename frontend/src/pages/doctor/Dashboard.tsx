import { Link } from 'react-router-dom'
import { AlertTriangle, CalendarCheck, CheckCircle2, Users } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, Empty, PageHeader, Spinner, StatCard, useAsync } from '../../components/ui'
import { get } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { fmtDate, fmtDateShort, isoDay } from '../../lib/format'
import { ApptRow, type DocAppt } from './shared'

interface Dash { today: DocAppt[]; stats: { todayTotal: number; todayDone: number; patients: number; urgentToday: number }; week: { day: string; completed: number; noShow: number }[] }

export default function DoctorDashboard() {
  const { user } = useAuth()
  const { data, loading, reload } = useAsync(() => get<Dash>('/doctor/dashboard'))
  if (loading || !data) return <Spinner />
  return (
    <>
      <PageHeader title={`Қайырлы күн, ${user?.fullName.split(' ')[0]}!`} subtitle={`Бүгін ${fmtDate(isoDay(new Date()))}`} actions={<Link to="/doctor/schedule" className="btn-secondary">Апталық кесте</Link>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={<CalendarCheck className="size-5" />} label="Бүгінгі қабылдаулар" value={data.stats.todayTotal} />
        <StatCard icon={<CheckCircle2 className="size-5" />} label="Аяқталды" value={`${data.stats.todayDone} / ${data.stats.todayTotal}`} tone="emerald" />
        <StatCard icon={<AlertTriangle className="size-5" />} label="Бүгін қаралуы керек (шұғыл)" value={data.stats.urgentToday} tone={data.stats.urgentToday ? 'amber' : 'emerald'} />
        <StatCard icon={<Users className="size-5" />} label="Менің пациенттерім" value={data.stats.patients} tone="indigo" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <h2 className="mb-3 font-bold">Бүгінгі кесте</h2>
          {data.today.length === 0 ? <Empty title="Бүгін қабылдау жоқ" /> : <ul className="grid gap-2">{data.today.map((a) => <ApptRow key={a.id} a={a} onChange={reload} />)}</ul>}
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 font-bold">Соңғы 7 күн</h2>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={data.week.map((w) => ({ ...w, day: fmtDateShort(w.day) }))}>
                <CartesianGrid stroke="#eef2f7" vertical={false} />
                <XAxis dataKey="day" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} fontSize={12} width={28} tickLine={false} axisLine={false} />
                <Tooltip /><Legend />
                <Bar dataKey="completed" name="Аяқталды" stackId="a" fill="#2563eb" radius={[0, 0, 0, 0]} />
                <Bar dataKey="noShow" name="Келмеді" stackId="a" fill="#f59e0b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </>
  )
}
