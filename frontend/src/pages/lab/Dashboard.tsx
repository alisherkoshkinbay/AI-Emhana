import { AlertTriangle, FileUp, FlaskConical, PenLine, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Card, Empty, ErrorBox, PageHeader, Spinner, StatCard, useAsync } from '../../components/ui'
import { get } from '../../lib/api'
import { LAB_STATUS, fmtDateShort, fmtTime } from '../../lib/format'

interface LabDash {
  today: { results: number; patients: number; abnormal: number }
  recent: { id: number; patientName: string; testName: string; value: number; unit: string; status: 'NORMAL' | 'LOW' | 'HIGH'; source: string; takenAt: string }[]
}

export default function LabDashboard() {
  const { data, loading, error } = useAsync(() => get<LabDash>('/lab/dashboard'))
  return (
    <>
      <PageHeader title="Зертхана кабинеті" subtitle="Нәтижелер серверде нормамен салыстырылады, пациентке хабарлама өзі барады"
        actions={<div className="flex gap-2"><Link to="/lab/enter" className="btn-secondary"><PenLine className="size-4" />Қолмен енгізу</Link><Link to="/lab/import" className="btn-primary"><FileUp className="size-4" />Файлмен жүктеу</Link></div>} />
      <ErrorBox msg={error} />
      {loading || !data ? <Spinner /> : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <StatCard icon={<FlaskConical />} label="Бүгін енгізілген нәтиже" value={data.today.results} />
            <StatCard icon={<Users />} label="Бүгінгі пациенттер" value={data.today.patients} tone="indigo" />
            <StatCard icon={<AlertTriangle />} label="Нормадан тыс" value={data.today.abnormal} tone="amber" hint="дәрігер назарына" />
          </div>
          <Card className="overflow-hidden">
            <p className="border-b border-slate-100 px-5 py-4 font-bold">Соңғы енгізілгендер</p>
            {data.recent.length === 0 ? <div className="p-5"><Empty title="Әзірге нәтиже енгізілмеген" text="Пациентті тауып нәтиже енгізіңіз немесе зертхана жүйесінен CSV жүктеңіз." /></div> : (
              <div className="overflow-x-auto"><table className="w-full min-w-[640px]">
                <thead><tr className="border-b border-slate-100"><th className="table-head">Уақыты</th><th className="table-head">Пациент</th><th className="table-head">Талдау</th><th className="table-head">Нәтиже</th><th className="table-head">Тәсілі</th></tr></thead>
                <tbody>{data.recent.map((r) => (
                  <tr key={r.id} className="border-b border-slate-50">
                    <td className="table-cell text-slate-500">{fmtDateShort(r.takenAt)}, {fmtTime(r.takenAt)}</td>
                    <td className="table-cell font-medium">{r.patientName}</td><td className="table-cell">{r.testName}</td>
                    <td className="table-cell"><b>{r.value}</b> {r.unit} <Badge className={LAB_STATUS[r.status].cls}>{LAB_STATUS[r.status].label}</Badge></td>
                    <td className="table-cell text-slate-500">{r.source === 'import' ? 'CSV файл' : 'Қолмен'}</td>
                  </tr>))}</tbody>
              </table></div>
            )}
          </Card>
        </>
      )}
    </>
  )
}
