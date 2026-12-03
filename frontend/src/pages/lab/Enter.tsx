import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search, UserRound } from 'lucide-react'
import { Badge, Card, Empty, ErrorBox, PageHeader, toast } from '../../components/ui'
import { errorText, get, post } from '../../lib/api'
import { LAB_STATUS, fmtDate, nowLocal } from '../../lib/format'

interface LabTest { code: string; name: string; unit: string; min: number; max: number }
interface Found { id: number; fullName: string; email: string; phone: string | null; birthDate: string | null }

const statusOf = (v: number, t: LabTest) => (v < t.min ? 'LOW' : v > t.max ? 'HIGH' : 'NORMAL') as keyof typeof LAB_STATUS

/** Find the patient -> type the values of the sample -> save. Empty fields are skipped. */
export default function LabEnter() {
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(params.get('q') ?? '')
  const [found, setFound] = useState<Found[] | null>(null)
  const [patient, setPatient] = useState<Found | null>(null)
  const [tests, setTests] = useState<LabTest[]>([])
  const [values, setValues] = useState<Record<string, string>>({})
  const [takenAt, setTakenAt] = useState(nowLocal())
  const [note, setNote] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { get<LabTest[]>('/lab/tests').then(setTests).catch((e) => setErr(errorText(e))) }, [])
  useEffect(() => { const x = params.get('q'); if (x && x.length >= 3) search(x) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function search(text = q) {
    setErr(null); setPatient(null)
    if (text.trim().length < 3) { setErr('Кемінде 3 таңба енгізіңіз: аты, email немесе телефон'); return }
    setParams({ q: text.trim() })
    try { setFound(await get<Found[]>(`/lab/patients?q=${encodeURIComponent(text.trim())}`)) } catch (e) { setErr(errorText(e)) }
  }

  const filled = tests.filter((t) => values[t.code]?.trim()).map((t) => ({ t, v: Number(values[t.code].replace(',', '.')) }))
  const invalid = filled.some(({ v }) => !Number.isFinite(v) || v < 0)

  async function save() {
    if (!patient) return
    setBusy(true); setErr(null)
    try {
      await post('/lab/results', { patientId: patient.id, takenAt, note, results: filled.map(({ t, v }) => ({ testCode: t.code, value: v })) })
      toast(`${filled.length} нәтиже сақталды, пациентке хабарлама жіберілді`)
      setValues({}); setNote(''); setPatient(null); setFound(null); setQ('')
    } catch (e) { setErr(errorText(e)) } finally { setBusy(false) }
  }

  return (
    <>
      <PageHeader title="Нәтиже енгізу" subtitle="Пациентті тауып, сынама көрсеткіштерін енгізіңіз — норма мен мәртебе автоматты есептеледі" />
      <ErrorBox msg={err} />
      <div className="mt-4 grid gap-6 lg:grid-cols-[22rem_1fr]">
        <Card className="h-fit p-5">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); search() }}>
            <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Аты, email немесе телефон" aria-label="Пациентті іздеу" />
            <button className="btn-primary !px-3" aria-label="Іздеу"><Search className="size-4" /></button>
          </form>
          <p className="mt-2 text-xs text-slate-500">Құпиялық үшін тізім толық ашылмайды — тек іздеу арқылы. Телефон жасырылған.</p>
          <ul className="mt-4 grid gap-2">
            {found?.length === 0 && <li className="text-sm text-slate-500">Пациент табылмады</li>}
            {found?.map((p) => (
              <li key={p.id}><button onClick={() => setPatient(p)}
                className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${patient?.id === p.id ? 'border-brand-500 bg-brand-50' : 'border-slate-200 hover:border-brand-200'}`}>
                <span className="grid size-9 place-items-center rounded-full bg-brand-100 text-brand-700"><UserRound className="size-4" /></span>
                <span className="min-w-0"><span className="block truncate font-semibold">{p.fullName}</span>
                  <span className="block truncate text-xs text-slate-500">{p.birthDate ? fmtDate(p.birthDate) + ' т.ж. · ' : ''}{p.phone ?? p.email}</span></span>
              </button></li>
            ))}
          </ul>
        </Card>

        {!patient ? <Empty title="Алдымен пациентті таңдаңыз" text="Мысалы: «Айдана» немесе patient@emhana.kz" /> : (
          <Card className="p-5">
            <div className="flex flex-wrap items-end gap-4">
              <div className="min-w-0 flex-1"><p className="text-sm text-slate-500">Пациент</p><p className="text-lg font-bold">{patient.fullName}</p></div>
              <div><label className="label" htmlFor="taken">Сынама алынған уақыт</label><input id="taken" type="datetime-local" className="input" value={takenAt} max={nowLocal()} onChange={(e) => setTakenAt(e.target.value)} /></div>
            </div>
            <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[520px]">
              <thead><tr className="border-b border-slate-100"><th className="table-head">Көрсеткіш</th><th className="table-head">Мәні</th><th className="table-head">Норма</th><th className="table-head">Мәртебе</th></tr></thead>
              <tbody>{tests.map((t) => {
                const raw = values[t.code] ?? '', v = Number(raw.replace(',', '.')), ok = raw.trim() !== '' && Number.isFinite(v)
                return (
                  <tr key={t.code} className="border-b border-slate-50">
                    <td className="table-cell"><b>{t.name}</b> <span className="text-xs text-slate-400">{t.code}</span></td>
                    <td className="table-cell"><div className="flex items-center gap-2"><input inputMode="decimal" className="input w-28 !py-1.5" value={raw} aria-label={t.name}
                      onChange={(e) => setValues({ ...values, [t.code]: e.target.value })} /><span className="text-xs text-slate-500">{t.unit}</span></div></td>
                    <td className="table-cell text-slate-500">{t.min}–{t.max}</td>
                    <td className="table-cell">{ok && <Badge className={LAB_STATUS[statusOf(v, t)].cls}>{LAB_STATUS[statusOf(v, t)].label}</Badge>}</td>
                  </tr>)
              })}</tbody>
            </table></div>
            <div className="mt-4"><label className="label" htmlFor="note">Ескертпе (міндетті емес)</label><input id="note" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Мысалы: аш қарынға тапсырылды" /></div>
            <div className="mt-5 flex items-center justify-end gap-3">
              <p className="text-sm text-slate-500">{filled.length} көрсеткіш толтырылды</p>
              <button className="btn-primary" disabled={busy || filled.length === 0 || invalid} onClick={save}>{busy ? 'Сақталып жатыр…' : 'Сақтау және пациентке жіберу'}</button>
            </div>
          </Card>
        )}
      </div>
    </>
  )
}
