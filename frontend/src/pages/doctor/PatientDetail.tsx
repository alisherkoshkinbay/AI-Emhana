import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ClipboardPlus, FlaskConical } from 'lucide-react'
import LabChart from '../../components/LabChart'
import { Badge, Card, Empty, ErrorBox, Modal, Spinner, Tabs, toast, useAsync } from '../../components/ui'
import { errorText, get, post, type ApptStatus, type LabResult, type MedicalRecord, type Urgency } from '../../lib/api'
import { LAB_STATUS, STATUS, URGENCY, ageFrom, fmtDate, fmtTime } from '../../lib/format'

interface Detail {
  id: number; fullName: string; phone: string | null; email: string; birthDate: string | null; gender: string | null
  bloodType: string | null; allergies: string; chronicConditions: string
  records: MedicalRecord[]; labs: LabResult[]; appointments: { id: number; startAt: string; status: ApptStatus; reason: string; urgency: Urgency }[]
}

type DTab = 'records' | 'labs' | 'appointments'
const LAB_TESTS = [['HGB', 'Гемоглобин, г/л'], ['WBC', 'Лейкоциттер, ×10⁹/л'], ['RBC', 'Эритроциттер, ×10¹²/л'], ['PLT', 'Тромбоциттер, ×10⁹/л'], ['ESR', 'ЭТЖ, мм/сағ'],
  ['GLU', 'Глюкоза, ммоль/л'], ['CHOL', 'Холестерин, ммоль/л'], ['ALT', 'АЛТ, Б/л'], ['CRP', 'С-реактивті ақуыз, мг/л'], ['TSH', 'ТТГ, мМЕ/л']]

export default function PatientDetail() {
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const { data, loading, error, reload } = useAsync(() => get<Detail>(`/doctor/patients/${id}`), [id])
  const [tab, setTab] = useState<DTab>('records')
  const [recordOpen, setRecordOpen] = useState(false)
  const [labOpen, setLabOpen] = useState(false)
  const [rec, setRec] = useState({ appointmentId: '', complaints: '', diagnosis: '', conclusion: '', prescription: '' })
  const [lab, setLab] = useState({ testCode: 'HGB', value: '', note: '' })
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Opened from the schedule with ?record=<appointmentId>: start writing the conclusion immediately
  useEffect(() => {
    const a = params.get('record')
    if (a && data) {
      const appt = data.appointments.find((x) => x.id === Number(a))
      setRec((r) => ({ ...r, appointmentId: a, complaints: appt?.reason ?? '' })); setRecordOpen(true)
      setParams({}, { replace: true })
    }
  }, [params, data]) // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox msg={error ?? 'Табылмады'} />
  const openAppts = data.appointments.filter((a) => a.status === 'BOOKED' || a.status === 'CONFIRMED')
  const labTests = [...new Set(data.labs.map((l) => l.testCode))]

  async function saveRecord(e: React.FormEvent) {
    e.preventDefault(); setErr(null); setBusy(true)
    try {
      await post(`/doctor/patients/${id}/records`, { ...rec, appointmentId: rec.appointmentId ? Number(rec.appointmentId) : undefined })
      toast('Қорытынды сақталды, пациентке хабарланды'); setRecordOpen(false)
      setRec({ appointmentId: '', complaints: '', diagnosis: '', conclusion: '', prescription: '' }); reload()
    } catch (e) { setErr(errorText(e)) } finally { setBusy(false) }
  }
  async function saveLab(e: React.FormEvent) {
    e.preventDefault(); setErr(null); setBusy(true)
    try {
      await post(`/doctor/patients/${id}/labs`, { testCode: lab.testCode, value: Number(lab.value.replace(',', '.')), note: lab.note })
      toast('Талдау нәтижесі енгізілді'); setLabOpen(false); setLab({ testCode: 'HGB', value: '', note: '' }); reload(); setTab('labs')
    } catch (e) { setErr(errorText(e)) } finally { setBusy(false) }
  }

  return (
    <>
      <Link to="/doctor/patients" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-ink"><ArrowLeft className="size-4" />Пациенттер</Link>
      <Card className="mb-6 p-6">
        <div className="flex flex-wrap items-start gap-5">
          <span className="grid size-16 place-items-center rounded-2xl bg-gradient-to-br from-brand-100 to-brand-200 text-xl font-bold text-brand-700">{data.fullName.split(' ').map((p) => p[0]).join('').slice(0, 2)}</span>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold">{data.fullName}</h1>
            <p className="text-sm text-slate-500">{ageFrom(data.birthDate) != null ? `${ageFrom(data.birthDate)} жас` : 'Жасы белгісіз'}{data.gender ? `, ${data.gender === 'female' ? 'әйел' : 'ер'}` : ''} · {data.phone ?? data.email}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <Badge className="bg-rose-50 text-rose-700 ring-rose-200">Қан тобы: {data.bloodType ?? '—'}</Badge>
              <Badge className={data.allergies ? 'bg-amber-50 text-amber-800 ring-amber-200' : 'bg-slate-100 text-slate-600 ring-slate-200'}>Аллергия: {data.allergies || 'жоқ'}</Badge>
              {data.chronicConditions && <Badge className="bg-indigo-50 text-indigo-700 ring-indigo-200">{data.chronicConditions}</Badge>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" onClick={() => { setErr(null); setRecordOpen(true) }}><ClipboardPlus className="size-4" />Қорытынды жазу</button>
            <button className="btn-secondary" onClick={() => { setErr(null); setLabOpen(true) }}><FlaskConical className="size-4" />Талдау енгізу</button>
          </div>
        </div>
      </Card>

      <div className="mb-4"><Tabs<DTab> value={tab} onChange={setTab} items={[
        { value: 'records', label: 'Медициналық жазбалар', count: data.records.length },
        { value: 'labs', label: 'Талдаулар', count: data.labs.length },
        { value: 'appointments', label: 'Маған қабылдаулар', count: data.appointments.length },
      ]} /></div>

      {tab === 'records' && (data.records.length === 0 ? <Empty title="Жазба жоқ" /> : (
        <div className="grid gap-3">{data.records.map((r) => (
          <Card key={r.id} className="p-5">
            <p className="text-xs font-semibold text-slate-400">{fmtDate(r.createdAt)}, {fmtTime(r.createdAt)}</p>
            <p className="mt-1 text-lg font-bold">{r.diagnosis}</p>
            <dl className="mt-2 grid gap-3 text-sm sm:grid-cols-3">
              {r.complaints && <div><dt className="text-xs font-semibold text-slate-500">Шағымдар</dt><dd>{r.complaints}</dd></div>}
              {r.conclusion && <div><dt className="text-xs font-semibold text-slate-500">Қорытынды</dt><dd>{r.conclusion}</dd></div>}
              {r.prescription && <div><dt className="text-xs font-semibold text-slate-500">Тағайындау</dt><dd>{r.prescription}</dd></div>}
            </dl>
          </Card>
        ))}</div>
      ))}

      {tab === 'labs' && (data.labs.length === 0 ? <Empty title="Талдау жоқ" /> : (
        <div className="grid gap-4">
          {labTests.filter((c) => data.labs.filter((l) => l.testCode === c).length > 1).slice(0, 2).map((c) => (
            <Card key={c} className="p-5"><p className="font-semibold">{data.labs.find((l) => l.testCode === c)?.testName}: динамика</p><LabChart items={data.labs.filter((l) => l.testCode === c)} /></Card>
          ))}
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[560px]">
              <thead className="bg-slate-50"><tr><th className="table-head">Талдау</th><th className="table-head">Нәтиже</th><th className="table-head">Норма</th><th className="table-head">Мәртебе</th><th className="table-head">Күні</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{data.labs.map((l) => (
                <tr key={l.id}><td className="table-cell font-medium">{l.testName}</td><td className="table-cell tabular-nums"><b>{l.value}</b> {l.unit}</td><td className="table-cell text-slate-500">{l.refMin}–{l.refMax}</td>
                  <td className="table-cell"><Badge className={LAB_STATUS[l.status].cls}>{LAB_STATUS[l.status].label}</Badge></td><td className="table-cell text-slate-500">{fmtDate(l.takenAt)}</td></tr>
              ))}</tbody>
            </table>
          </Card>
        </div>
      ))}

      {tab === 'appointments' && (
        <Card className="divide-y divide-slate-100">{data.appointments.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center gap-3 p-4">
            <span className="w-36 text-sm font-semibold">{fmtDate(a.startAt)}, {fmtTime(a.startAt)}</span>
            <span className={`size-2.5 rounded-full ${URGENCY[a.urgency].dot}`} />
            <span className="min-w-0 flex-1 truncate text-sm text-slate-600">{a.reason || '—'}</span>
            <Badge className={STATUS[a.status].cls}>{STATUS[a.status].label}</Badge>
          </div>
        ))}</Card>
      )}

      <Modal open={recordOpen} onClose={() => setRecordOpen(false)} title="Медициналық жазба және қорытынды" wide>
        <form className="grid gap-4" onSubmit={saveRecord}>
          <div><label className="label" htmlFor="ap">Қабылдау</label>
            <select id="ap" className="input" value={rec.appointmentId} onChange={(e) => setRec({ ...rec, appointmentId: e.target.value })}>
              <option value="">Қабылдауға байланыссыз жазба</option>
              {openAppts.map((a) => <option key={a.id} value={a.id}>{fmtDate(a.startAt)}, {fmtTime(a.startAt)} — {a.reason || 'себеп жоқ'}</option>)}
            </select>
            {rec.appointmentId && <p className="mt-1 text-xs text-slate-500">Сақтағанда қабылдау «Аяқталды» мәртебесіне өтеді.</p>}
          </div>
          <div><label className="label" htmlFor="cm">Шағымдар</label><textarea id="cm" className="input min-h-16" value={rec.complaints} onChange={(e) => setRec({ ...rec, complaints: e.target.value })} /></div>
          <div><label className="label" htmlFor="dg">Диагноз *</label><input id="dg" className="input" required minLength={2} value={rec.diagnosis} onChange={(e) => setRec({ ...rec, diagnosis: e.target.value })} /></div>
          <div><label className="label" htmlFor="cc">Қорытынды</label><textarea id="cc" className="input min-h-20" value={rec.conclusion} onChange={(e) => setRec({ ...rec, conclusion: e.target.value })} /></div>
          <div><label className="label" htmlFor="pr">Тағайындау</label><textarea id="pr" className="input min-h-20" value={rec.prescription} onChange={(e) => setRec({ ...rec, prescription: e.target.value })} /></div>
          <ErrorBox msg={err} />
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setRecordOpen(false)}>Бас тарту</button><button className="btn-primary" disabled={busy}>Сақтау</button></div>
        </form>
      </Modal>

      <Modal open={labOpen} onClose={() => setLabOpen(false)} title="Талдау нәтижесін енгізу">
        <form className="grid gap-4" onSubmit={saveLab}>
          <div><label className="label" htmlFor="lt">Талдау түрі</label>
            <select id="lt" className="input" value={lab.testCode} onChange={(e) => setLab({ ...lab, testCode: e.target.value })}>{LAB_TESTS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
          <div><label className="label" htmlFor="lv">Мәні *</label><input id="lv" className="input" required inputMode="decimal" pattern="[0-9]+([.,][0-9]+)?" value={lab.value} onChange={(e) => setLab({ ...lab, value: e.target.value })} /></div>
          <div><label className="label" htmlFor="ln">Ескерту</label><input id="ln" className="input" value={lab.note} onChange={(e) => setLab({ ...lab, note: e.target.value })} /></div>
          <p className="text-xs text-slate-500">Норма мен мәртебе (қалыпты / төмен / жоғары) сервер жағында автоматты есептеледі.</p>
          <ErrorBox msg={err} />
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setLabOpen(false)}>Бас тарту</button><button className="btn-primary" disabled={busy}>Сақтау</button></div>
        </form>
      </Modal>
    </>
  )
}
