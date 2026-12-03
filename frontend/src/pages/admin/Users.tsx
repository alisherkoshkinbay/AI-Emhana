import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { KeyRound, Lock, Pencil, Plus, Search, Trash2, Unlock } from 'lucide-react'
import { Badge, Card, Empty, ErrorBox, Modal, PageHeader, Spinner, toast, useAsync } from '../../components/ui'
import { del, errorText, get, patch, post, type Role, type Specialty } from '../../lib/api'
import { ROLE_NAME } from '../../lib/auth'
import { ageFrom, fmtDate } from '../../lib/format'

interface UserRow {
  id: number; fullName: string; email: string; phone: string | null; role: Role; isActive: boolean; createdAt: string
  patientId: number | null; birthDate: string | null; doctorId: number | null; specialty: string | null; specialtyName: string | null; room: string | null
}
interface ClinicRow { id: number; name: string; regionName: string }

/** One screen, three uses: patients, doctors, all accounts. */
export default function Users({ mode }: { mode: 'patients' | 'doctors' | 'accounts' }) {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const role = mode === 'patients' ? 'PATIENT' : mode === 'doctors' ? 'DOCTOR' : (params.get('role') ?? '')
  const active = params.get('active') ?? ''
  const [text, setText] = useState(q)
  useEffect(() => setText(q), [q])
  const qs = new URLSearchParams({ ...(q ? { q } : {}), ...(role ? { role } : {}), ...(active ? { active } : {}) }).toString()
  const { data, loading, error, reload } = useAsync(() => get<UserRow[]>(`/admin/users?${qs}`), [qs])
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<UserRow | null>(null)
  const [resetting, setResetting] = useState<UserRow | null>(null)
  const [deleting, setDeleting] = useState<UserRow | null>(null)

  const setParam = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p) }
  const title = { patients: 'Пациенттер', doctors: 'Дәрігерлер', accounts: 'Аккаунттар' }[mode]

  async function toggle(u: UserRow) {
    try { await patch(`/admin/users/${u.id}`, { isActive: !u.isActive }); toast(u.isActive ? 'Аккаунт бұғатталды' : 'Аккаунт ашылды'); reload() }
    catch (e) { toast(errorText(e), 'err') }
  }

  return (
    <>
      <PageHeader title={title} subtitle={data ? `${data.length} жазба` : undefined}
        actions={mode !== 'accounts' && <button className="btn-primary" onClick={() => setAdding(true)}><Plus className="size-4" />{mode === 'patients' ? 'Пациент қосу' : 'Дәрігер қосу'}</button>} />
      <Card className="mb-4 grid gap-3 p-4 md:grid-cols-[1fr_12rem_12rem]">
        <form className="relative" onSubmit={(e) => { e.preventDefault(); setParam('q', text.trim()) }}>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Аты, email немесе телефон" value={text} onChange={(e) => setText(e.target.value)} aria-label="Іздеу" />
        </form>
        {mode === 'accounts' ? (
          <select className="input" value={role} onChange={(e) => setParam('role', e.target.value)} aria-label="Рөл">
            <option value="">Барлық рөлдер</option><option value="PATIENT">Пациент</option><option value="DOCTOR">Дәрігер</option><option value="ADMIN">Әкімші</option><option value="LAB">Зертхана</option>
          </select>
        ) : <div className="hidden md:block" />}
        <select className="input" value={active} onChange={(e) => setParam('active', e.target.value)} aria-label="Мәртебе">
          <option value="">Барлығы</option><option value="true">Белсенді</option><option value="false">Бұғатталған</option>
        </select>
      </Card>
      <ErrorBox msg={error} />
      {loading ? <Spinner /> : !data?.length ? <Empty title="Ештеңе табылмады" /> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead className="bg-slate-50"><tr>
              <th className="table-head">Аты-жөні</th><th className="table-head">Email / телефон</th>
              <th className="table-head">{mode === 'doctors' ? 'Мамандық' : mode === 'patients' ? 'Жасы' : 'Рөл'}</th>
              <th className="table-head">Тіркелген</th><th className="table-head">Мәртебе</th><th className="table-head text-right">Әрекеттер</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/60">
                  <td className="table-cell font-semibold">{u.fullName}</td>
                  <td className="table-cell"><span className="block">{u.email}</span><span className="text-xs text-slate-500">{u.phone ?? ''}</span></td>
                  <td className="table-cell">{mode === 'doctors' ? `${u.specialtyName ?? '—'}, ${u.room ?? ''}-каб.` : mode === 'patients' ? (ageFrom(u.birthDate) ?? '—') : ROLE_NAME[u.role]}</td>
                  <td className="table-cell text-slate-500">{fmtDate(u.createdAt)}</td>
                  <td className="table-cell">{u.isActive ? <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-200">Белсенді</Badge> : <Badge className="bg-slate-100 text-slate-500 ring-slate-200">Бұғатталған</Badge>}</td>
                  <td className="table-cell">
                    <div className="flex justify-end gap-1">
                      <button className="btn-ghost btn-sm" title="Өңдеу" onClick={() => setEditing(u)}><Pencil className="size-3.5" /></button>
                      <button className="btn-ghost btn-sm" title="Құпиясөзді ауыстыру" onClick={() => setResetting(u)}><KeyRound className="size-3.5" /></button>
                      {u.role !== 'ADMIN' && <button className="btn-ghost btn-sm" title={u.isActive ? 'Бұғаттау' : 'Ашу'} onClick={() => toggle(u)}>{u.isActive ? <Lock className="size-3.5" /> : <Unlock className="size-3.5" />}</button>}
                      {u.role !== 'ADMIN' && <button className="btn-ghost btn-sm text-rose-600" title="Жою" onClick={() => setDeleting(u)}><Trash2 className="size-3.5" /></button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {adding && <AddUser mode={mode === 'doctors' ? 'doctor' : 'patient'} onClose={() => setAdding(false)} onDone={reload} />}
      {editing && <EditUser u={editing} onClose={() => setEditing(null)} onDone={reload} />}
      {resetting && <ResetPassword u={resetting} onClose={() => setResetting(null)} />}
      <Modal open={!!deleting} onClose={() => setDeleting(null)} title="Аккаунтты жою">
        <p className="text-sm text-slate-600">«{deleting?.fullName}» жойылады. Пациенттің жазылулары мен картасы бірге жойылады. Медициналық жазбасы бар дәрігер жойылмайды — бұғатталады.</p>
        <div className="mt-5 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setDeleting(null)}>Бас тарту</button>
          <button className="btn-danger" onClick={async () => {
            try { const r = await del<{ deactivated?: boolean; message?: string }>(`/admin/users/${deleting!.id}`); toast(r.deactivated ? r.message! : 'Жойылды'); setDeleting(null); reload() }
            catch (e) { toast(errorText(e), 'err') }
          }}>Жою</button></div>
      </Modal>
    </>
  )
}

function AddUser({ mode, onClose, onDone }: { mode: 'patient' | 'doctor'; onClose: () => void; onDone: () => void }) {
  const { data: specs } = useAsync(() => get<Specialty[]>('/specialties'))
  const { data: clinics } = useAsync(() => (mode === 'doctor' ? get<ClinicRow[]>('/admin/clinics') : Promise.resolve([])))
  const [f, setF] = useState({ fullName: '', email: '', password: '', phone: '', birthDate: '', gender: '', specialty: 'therapy', clinicId: '', room: '', experienceYears: '1', slotMinutes: '20' })
  const [err, setErr] = useState<string | null>(null)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(null)
    try {
      const base = { fullName: f.fullName, email: f.email, password: f.password, phone: f.phone || undefined }
      if (mode === 'patient') await post('/admin/patients', { ...base, birthDate: f.birthDate || undefined, gender: f.gender || undefined })
      else await post('/admin/doctors', { ...base, specialty: f.specialty, clinicId: Number(f.clinicId), room: f.room, experienceYears: Number(f.experienceYears), slotMinutes: Number(f.slotMinutes) })
      toast(mode === 'patient' ? 'Пациент қосылды' : 'Дәрігер қосылды'); onDone(); onClose()
    } catch (e) { setErr(errorText(e)) }
  }
  return (
    <Modal open onClose={onClose} title={mode === 'patient' ? 'Жаңа пациент' : 'Жаңа дәрігер'} wide>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
        <div className="sm:col-span-2"><label className="label" htmlFor="a-fn">Аты-жөні *</label><input id="a-fn" className="input" required value={f.fullName} onChange={set('fullName')} /></div>
        <div><label className="label" htmlFor="a-em">Email *</label><input id="a-em" type="email" className="input" required value={f.email} onChange={set('email')} /></div>
        <div><label className="label" htmlFor="a-ph">Телефон</label><input id="a-ph" className="input" placeholder="+77011234567" value={f.phone} onChange={set('phone')} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="a-pw">Бастапқы құпиясөз *</label><input id="a-pw" className="input" required value={f.password} onChange={set('password')} placeholder="8+ таңба, әріп пен сан" /></div>
        {mode === 'patient' ? (<>
          <div><label className="label" htmlFor="a-bd">Туған күні</label><input id="a-bd" type="date" className="input" value={f.birthDate} onChange={set('birthDate')} /></div>
          <div><label className="label" htmlFor="a-g">Жынысы</label><select id="a-g" className="input" value={f.gender} onChange={set('gender')}><option value="">—</option><option value="female">Әйел</option><option value="male">Ер</option></select></div>
        </>) : (<>
          <div><label className="label" htmlFor="a-sp">Мамандық *</label><select id="a-sp" className="input" value={f.specialty} onChange={set('specialty')}>{specs?.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select></div>
          <div><label className="label" htmlFor="a-cl">Емхана *</label><select id="a-cl" className="input" required value={f.clinicId} onChange={set('clinicId')}><option value="">Таңдаңыз</option>{clinics?.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.regionName})</option>)}</select></div>
          <div><label className="label" htmlFor="a-rm">Кабинет *</label><input id="a-rm" className="input" required value={f.room} onChange={set('room')} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="a-ex">Тәжірибе</label><input id="a-ex" type="number" min={0} max={60} className="input" value={f.experienceYears} onChange={set('experienceYears')} /></div>
            <div><label className="label" htmlFor="a-sl">Слот, мин</label><select id="a-sl" className="input" value={f.slotMinutes} onChange={set('slotMinutes')}>{[15, 20, 30, 40, 60].map((m) => <option key={m}>{m}</option>)}</select></div>
          </div>
        </>)}
        <div className="sm:col-span-2"><ErrorBox msg={err} /></div>
        <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="btn-secondary" onClick={onClose}>Бас тарту</button><button className="btn-primary">Қосу</button></div>
      </form>
    </Modal>
  )
}

function EditUser({ u, onClose, onDone }: { u: UserRow; onClose: () => void; onDone: () => void }) {
  const { data: specs } = useAsync(() => get<Specialty[]>('/specialties'))
  const [f, setF] = useState({ fullName: u.fullName, phone: u.phone ?? '', room: u.room ?? '', specialty: u.specialty ?? '' })
  const [err, setErr] = useState<string | null>(null)
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(null)
    try {
      await patch(`/admin/users/${u.id}`, { fullName: f.fullName, phone: f.phone || '', ...(u.role === 'DOCTOR' ? { room: f.room, specialty: f.specialty } : {}) })
      toast('Сақталды'); onDone(); onClose()
    } catch (e) { setErr(errorText(e)) }
  }
  return (
    <Modal open onClose={onClose} title="Аккаунтты өңдеу">
      <form className="grid gap-4" onSubmit={submit}>
        <div><label className="label" htmlFor="e-fn">Аты-жөні</label><input id="e-fn" className="input" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></div>
        <div><label className="label" htmlFor="e-ph">Телефон</label><input id="e-ph" className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
        {u.role === 'DOCTOR' && (<div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="e-sp">Мамандық</label><select id="e-sp" className="input" value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })}>{specs?.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select></div>
          <div><label className="label" htmlFor="e-rm">Кабинет</label><input id="e-rm" className="input" value={f.room} onChange={(e) => setF({ ...f, room: e.target.value })} /></div>
        </div>)}
        <ErrorBox msg={err} />
        <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose}>Бас тарту</button><button className="btn-primary">Сақтау</button></div>
      </form>
    </Modal>
  )
}

function ResetPassword({ u, onClose }: { u: UserRow; onClose: () => void }) {
  const [pw, setPw] = useState('')
  const [err, setErr] = useState<string | null>(null)
  return (
    <Modal open onClose={onClose} title={`Құпиясөзді ауыстыру: ${u.fullName}`}>
      <form className="grid gap-4" onSubmit={async (e) => {
        e.preventDefault(); setErr(null)
        try { await patch(`/admin/users/${u.id}`, { password: pw }); toast('Құпиясөз ауыстырылды'); onClose() } catch (e) { setErr(errorText(e)) }
      }}>
        <div><label className="label" htmlFor="r-pw">Жаңа құпиясөз</label><input id="r-pw" className="input" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="8+ таңба, әріп пен сан" required /></div>
        <ErrorBox msg={err} />
        <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose}>Бас тарту</button><button className="btn-primary">Сақтау</button></div>
      </form>
    </Modal>
  )
}
