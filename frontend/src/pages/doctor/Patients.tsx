import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { Card, Empty, PageHeader, Spinner, useAsync } from '../../components/ui'
import { get } from '../../lib/api'
import { ageFrom, fmtDate } from '../../lib/format'

interface Row { id: number; fullName: string; phone: string | null; birthDate: string | null; gender: string | null; visits: number; lastVisit: string | null }

export default function Patients() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const [text, setText] = useState(q)
  useEffect(() => setText(q), [q])
  const { data, loading } = useAsync(() => get<Row[]>(`/doctor/patients${q ? `?q=${encodeURIComponent(q)}` : ''}`), [q])
  return (
    <>
      <PageHeader title="Пациенттерім" subtitle="Сізге жазылған немесе қабылдауда болған пациенттер" />
      <form className="relative mb-4 max-w-md" onSubmit={(e) => { e.preventDefault(); setParams(text.trim() ? { q: text.trim() } : {}) }}>
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <input className="input pl-9" placeholder="Аты немесе телефоны" value={text} onChange={(e) => setText(e.target.value)} aria-label="Пациент іздеу" />
      </form>
      {loading ? <Spinner /> : !data?.length ? <Empty title="Пациент табылмады" /> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead className="bg-slate-50"><tr><th className="table-head">Пациент</th><th className="table-head">Жасы</th><th className="table-head">Телефон</th><th className="table-head">Қабылдаулар</th><th className="table-head">Соңғы қабылдау</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/60">
                  <td className="table-cell"><Link to={`/doctor/patients/${p.id}`} className="font-semibold text-brand-700 hover:underline">{p.fullName}</Link></td>
                  <td className="table-cell">{ageFrom(p.birthDate) ?? '—'}</td>
                  <td className="table-cell text-slate-500">{p.phone ?? '—'}</td>
                  <td className="table-cell">{p.visits}</td>
                  <td className="table-cell text-slate-500">{p.lastVisit ? fmtDate(p.lastVisit) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  )
}
