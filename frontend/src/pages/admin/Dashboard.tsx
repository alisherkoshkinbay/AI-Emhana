import { CalendarCheck, ClipboardList, FlaskConical, Stethoscope, UserX, Users } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, PageHeader, Spinner, StatCard, useAsync } from '../../components/ui'
import { get, type ApptStatus } from '../../lib/api'
import { STATUS } from '../../lib/format'

interface Stats {
  totals: { patients: number; doctors: number; records: number; labs: number; appointments30d: number; today: number }
  noShowRate: number; cancelRate: number
  byDay: { day: string; total: number; cancelled: number }[]
  bySpecialty: { code: string; name: string; count: number }[]
  byStatus: { status: ApptStatus; count: number }[]
}
const PIE = { BOOKED: '#3b82f6', CONFIRMED: '#6366f1', COMPLETED: '#10b981', CANCELLED: '#94a3b8', NO_SHOW: '#f59e0b' }

export default function AdminDashboard() {
  const { data, loading } = useAsync(() => get<Stats>('/admin/stats'))
  if (loading || !data) return <Spinner />
  const t = data.totals
  return (
    <>
      <PageHeader title="Жүйе статистикасы" subtitle="Соңғы 30 күн" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <StatCard icon={<Users className="size-5" />} label="Пациенттер" value={t.patients} />
        <StatCard icon={<Stethoscope className="size-5" />} label="Дәрігерлер" value={t.doctors} tone="indigo" />
        <StatCard icon={<CalendarCheck className="size-5" />} label="Қабылдаулар (30 күн)" value={t.appointments30d} hint={`Бүгін: ${t.today}`} tone="emerald" />
        <StatCard icon={<UserX className="size-5" />} label="Келмей қалғандар" value={`${data.noShowRate}%`} hint={`Болдырылмағаны: ${data.cancelRate}%`} tone="amber" />
        <StatCard icon={<ClipboardList className="size-5" />} label="Медициналық жазбалар" value={t.records} tone="indigo" />
        <StatCard icon={<FlaskConical className="size-5" />} label="Талдау нәтижелері" value={t.labs} tone="rose" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <h2 className="mb-3 font-bold">Күн сайынғы қабылдаулар</h2>
          <div className="h-72">
            <ResponsiveContainer>
              <AreaChart data={data.byDay} margin={{ left: -16, right: 8 }}>
                <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3b82f6" stopOpacity={0.35} /><stop offset="1" stopColor="#3b82f6" stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid stroke="#eef2f7" vertical={false} />
                <XAxis dataKey="day" fontSize={11} tickLine={false} axisLine={false} interval={3} />
                <YAxis allowDecimals={false} fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip /><Legend />
                <Area type="monotone" dataKey="total" name="Қабылдаулар" stroke="#2563eb" strokeWidth={2.5} fill="url(#g)" />
                <Area type="monotone" dataKey="cancelled" name="Болдырылмаған" stroke="#94a3b8" fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 font-bold">Мәртебе бойынша</h2>
          <div className="h-72">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={data.byStatus.filter((s) => s.count > 0).map((s) => ({ ...s, name: STATUS[s.status].label }))} dataKey="count" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2}>
                  {data.byStatus.filter((s) => s.count > 0).map((s) => <Cell key={s.status} fill={PIE[s.status]} />)}
                </Pie>
                <Tooltip /><Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5 xl:col-span-3">
          <h2 className="mb-3 font-bold">Мамандықтар бойынша сұраныс</h2>
          <div className="h-72">
            <ResponsiveContainer>
              <BarChart data={data.bySpecialty} margin={{ left: -16 }}>
                <CartesianGrid stroke="#eef2f7" vertical={false} />
                <XAxis dataKey="name" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip />
                <Bar dataKey="count" name="Қабылдаулар" fill="#2563eb" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </>
  )
}
