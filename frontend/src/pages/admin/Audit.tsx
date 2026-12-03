import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { Badge, Card, Empty, ErrorBox, PageHeader, Spinner, useAsync } from '../../components/ui'
import { get } from '../../lib/api'
import { ROLE_NAME } from '../../lib/auth'
import { fmtDateShort, fmtTime } from '../../lib/format'

interface Entry { id: number; role: 'PATIENT' | 'DOCTOR' | 'ADMIN' | 'LAB'; action: string; actionName: string; actorName: string | null; patientName: string | null; details: string; createdAt: string }
const ACTIONS = [['', 'Барлық әрекет'], ['VIEW_CARD', 'Картаны ашу'], ['ADD_RECORD', 'Жазба қосу'], ['ADD_LAB', 'Талдау енгізу'], ['IMPORT_LABS', 'Талдау файлы'], ['IMPORT_USERS', 'Аккаунт файлы']]

/** Who opened or changed whose medical data. Entries cannot be edited or deleted from the application. */
export default function Audit() {
  const [action, setAction] = useState('')
  const [q, setQ] = useState('')
  const [query, setQuery] = useState('')
  const { data, loading, error } = useAsync(() => get<Entry[]>(`/admin/audit?${new URLSearchParams({ ...(action && { action }), ...(query && { q: query }) })}`), [action, query])
  return (
    <>
      <PageHeader title="Аудит журналы" subtitle="Кім, қашан, кімнің медициналық деректерін ашты немесе өзгертті. Жазбаларды өзгерту не жою мүмкін емес." />
      <Card className="mb-4 flex flex-wrap gap-3 p-4">
        <select className="input max-w-56" value={action} onChange={(e) => setAction(e.target.value)} aria-label="Әрекет">{ACTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <form className="flex flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()) }}>
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Қызметкер немесе пациент аты" aria-label="Іздеу" /><button className="btn-secondary">Іздеу</button>
        </form>
      </Card>
      <ErrorBox msg={error} />
      {loading ? <Spinner /> : !data?.length ? <Empty title="Жазба жоқ" /> : (
        <Card className="overflow-x-auto"><table className="w-full min-w-[720px]">
          <thead><tr className="border-b border-slate-100"><th className="table-head">Уақыты</th><th className="table-head">Кім</th><th className="table-head">Әрекет</th><th className="table-head">Пациент</th><th className="table-head">Толығырақ</th></tr></thead>
          <tbody>{data.map((e) => (
            <tr key={e.id} className="border-b border-slate-50">
              <td className="table-cell whitespace-nowrap text-slate-500">{fmtDateShort(e.createdAt)}, {fmtTime(e.createdAt)}</td>
              <td className="table-cell"><b>{e.actorName ?? '—'}</b> <Badge className="bg-slate-100 text-slate-600 ring-slate-200">{ROLE_NAME[e.role]}</Badge></td>
              <td className="table-cell"><span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-4 text-brand-600" />{e.actionName}</span></td>
              <td className="table-cell">{e.patientName ?? '—'}</td>
              <td className="table-cell text-slate-500">{e.details}</td>
            </tr>))}</tbody>
        </table></Card>
      )}
    </>
  )
}
