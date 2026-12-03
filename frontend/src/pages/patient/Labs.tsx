import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bot } from 'lucide-react'
import LabChart from '../../components/LabChart'
import { Badge, Card, Empty, ErrorBox, PageHeader, Spinner, useAsync } from '../../components/ui'
import { get, type LabResult } from '../../lib/api'
import { LAB_STATUS, fmtDate } from '../../lib/format'

export default function Labs() {
  const { data, loading, error } = useAsync(() => get<LabResult[]>('/patient/labs'))
  const nav = useNavigate()
  const tests = useMemo(() => [...new Map((data ?? []).map((l) => [l.testCode, l.testName])).entries()], [data])
  const [test, setTest] = useState('')
  const current = test || tests[0]?.[0] || ''
  const [filter, setFilter] = useState<'all' | 'abnormal'>('all')
  const rows = (data ?? []).filter((l) => filter === 'all' || l.status !== 'NORMAL')

  const ask = (l: LabResult) => nav(`/patient/assistant?q=${encodeURIComponent(`${l.testName} деген не? Менің нәтижем ${l.value} ${l.unit} — бұл қалыпты ма?`)}`)

  return (
    <>
      <PageHeader title="Талдау нәтижелері" subtitle="Қалыпты аралықпен салыстыру және динамика" />
      <ErrorBox msg={error} />
      {loading ? <Spinner /> : !data?.length ? <Empty title="Нәтиже әлі жоқ" text="Дәрігер талдау нәтижесін енгізгенде осында көрінеді." /> : (
        <>
          <Card className="mb-6 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-bold">Динамика</h2>
              <select className="input w-auto" value={current} onChange={(e) => setTest(e.target.value)} aria-label="Талдау түрі">
                {tests.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </select>
            </div>
            <LabChart items={data.filter((l) => l.testCode === current)} />
            <p className="text-xs text-slate-500">Жасыл аймақ — ересектерге арналған шамамен қалыпты аралық. Нәтижені жасыңызға және жалпы жағдайыңызға қарай дәрігер бағалайды.</p>
          </Card>
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-4">
              <h2 className="font-bold">Барлық нәтижелер</h2>
              <select className="input w-auto" value={filter} onChange={(e) => setFilter(e.target.value as 'all' | 'abnormal')} aria-label="Сүзгі">
                <option value="all">Барлығы ({data.length})</option>
                <option value="abnormal">Нормадан тыс ({data.filter((l) => l.status !== 'NORMAL').length})</option>
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead className="bg-slate-50"><tr><th className="table-head">Талдау</th><th className="table-head">Нәтиже</th><th className="table-head">Қалыпты аралық</th><th className="table-head">Мәртебе</th><th className="table-head">Күні</th><th className="table-head" /></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50/60">
                      <td className="table-cell font-medium">{l.testName}</td>
                      <td className="table-cell tabular-nums"><b>{l.value}</b> <span className="text-xs text-slate-500">{l.unit}</span></td>
                      <td className="table-cell text-slate-500 tabular-nums">{l.refMin}–{l.refMax}</td>
                      <td className="table-cell"><Badge className={LAB_STATUS[l.status].cls}>{LAB_STATUS[l.status].label}</Badge></td>
                      <td className="table-cell text-slate-500">{fmtDate(l.takenAt)}</td>
                      <td className="table-cell text-right"><button className="btn-ghost btn-sm text-brand-600" onClick={() => ask(l)}><Bot className="size-3.5" />Түсіндіру</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </>
  )
}
