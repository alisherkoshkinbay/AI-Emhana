import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Bot, FlaskConical, MapPinned } from 'lucide-react'
import { Logo } from '../components/Layout'
import { ErrorBox } from '../components/ui'
import { errorText } from '../lib/api'
import { homeFor, useAuth } from '../lib/auth'

function Shell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      {/* picture side */}
      <aside className="relative hidden overflow-hidden bg-gradient-to-b from-brand-50 to-brand-100 lg:block">
        <div className="bg-mountains absolute inset-x-0 bottom-0 h-[62%]" aria-hidden />
        <div className="relative max-w-lg p-12">
          <Link to="/" className="flex items-center gap-2.5 text-xl font-bold"><Logo />AI Емхана</Link>
          <p className="mt-14 text-4xl font-extrabold leading-tight tracking-tight">Дәрігерге жазылу — бір минутта</p>
          <ul className="mt-6 grid gap-3 text-slate-700">
            {[[<Bot key="b" />, 'AI белгілерді талдап, қай маманға баруды айтады'], [<MapPinned key="m" />, 'Жақын емхананың ең ерте бос уақытын табады'], [<FlaskConical key="f" />, 'Талдау нәтижелері мен қорытынды — телефоныңызда']].map(([i, t]) => (
              <li key={String(t)} className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-xl bg-slate-50/80 text-brand-600 shadow-soft [&>svg]:size-[18px]">{i}</span>{t}</li>
            ))}
          </ul>
        </div>
      </aside>
      {/* form side */}
      <div className="relative grid place-items-center px-4 py-10">
        <div className="bg-mountains pointer-events-none absolute inset-x-0 bottom-0 h-48 opacity-30 lg:hidden" aria-hidden />
        <div className="relative w-full max-w-md">
          <Link to="/" className="mb-6 flex items-center justify-center gap-2.5 text-xl font-bold lg:hidden"><Logo />AI Емхана</Link>
          <div className="card p-7">
            <h1 className="text-2xl font-bold">{title}</h1>
            <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
            <div className="mt-6">{children}</div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function Login() {
  const { login } = useAuth()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(null); setBusy(true)
    try {
      const u = await login(email, password)
      const next = params.get('next')
      nav(next && u.role === 'PATIENT' ? next : homeFor(u.role))
    } catch (e) { setErr(errorText(e)) } finally { setBusy(false) }
  }

  return (
    <Shell title="Жүйеге кіру" subtitle="Рөліңізге сай кабинет өзі ашылады">
      <form className="grid gap-4" onSubmit={submit}>
        <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" autoComplete="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div><label className="label" htmlFor="pw">Құпиясөз</label><input id="pw" type="password" autoComplete="current-password" required className="input" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <ErrorBox msg={err} />
        <button className="btn-primary !py-3" disabled={busy}>{busy ? 'Кіріп жатыр…' : 'Кіру'}</button>
        <p className="text-center text-sm text-slate-500">Аккаунтыңыз жоқ па? <Link to="/register" className="font-semibold text-brand-600">Тіркелу</Link></p>
        <div className="border-t border-dashed border-slate-200 pt-4">
          <p className="mb-2 text-xs font-medium text-slate-500">Демо аккаунттар (бір басу)</p>
          <div className="flex flex-wrap gap-2">
            {[['Пациент', 'patient@emhana.kz', 'Patient123'], ['Дәрігер', 'doctor@emhana.kz', 'Doctor123'], ['Әкімші', 'admin@emhana.kz', 'Admin123'], ['Зертхана', 'lab@emhana.kz', 'Lab12345']].map(([l, e, p]) => (
              <button type="button" key={e} className="chip" onClick={() => { setEmail(e); setPassword(p) }}>{l}</button>
            ))}
          </div>
          {import.meta.env.VITE_DEMO && (
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200">
              Бұл — браузердегі демо: барлық деректер ойдан шығарылған және тек осы браузерде сақталады. Gemini, Python моделі, көше картасы және OpenStreetMap іздеуі тек сервері бар толық нұсқада істейді.
            </p>
          )}
        </div>
      </form>
    </Shell>
  )
}

export function Register() {
  const { register } = useAuth()
  const nav = useNavigate()
  const [f, setF] = useState({ fullName: '', email: '', password: '', phone: '', birthDate: '', gender: '' })
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(null)
    if (f.password.length < 8 || !/\d/.test(f.password)) return setErr('Құпиясөз кемінде 8 таңба, әріп пен сан болуы керек')
    setBusy(true)
    try {
      await register({ fullName: f.fullName, email: f.email, password: f.password, phone: f.phone.replace(/[\s()-]/g, '') || undefined,
        birthDate: f.birthDate || undefined, gender: f.gender || undefined })
      nav('/patient')
    } catch (e) { setErr(errorText(e)) } finally { setBusy(false) }
  }

  return (
    <Shell title="Тіркелу" subtitle="Пациент ретінде тіркелесіз. Дәрігер аккаунтын әкімші ашады.">
      <form className="grid gap-4" onSubmit={submit}>
        <div><label className="label" htmlFor="fn">Аты-жөні</label><input id="fn" required className="input" autoComplete="name" value={f.fullName} onChange={set('fullName')} /></div>
        <div><label className="label" htmlFor="em">Email</label><input id="em" type="email" required className="input" autoComplete="email" value={f.email} onChange={set('email')} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="bd">Туған күні</label><input id="bd" type="date" className="input" value={f.birthDate} onChange={set('birthDate')} /></div>
          <div><label className="label" htmlFor="gn">Жынысы</label>
            <select id="gn" className="input" value={f.gender} onChange={set('gender')}><option value="">—</option><option value="female">Әйел</option><option value="male">Ер</option></select></div>
        </div>
        <div><label className="label" htmlFor="ph">Телефон <span className="font-normal text-slate-400">(міндетті емес)</span></label><input id="ph" type="tel" className="input" placeholder="+77011234567" value={f.phone} onChange={set('phone')} /></div>
        <div><label className="label" htmlFor="pw2">Құпиясөз <span className="font-normal text-slate-400">(8+ таңба, әріп пен сан)</span></label><input id="pw2" type="password" required autoComplete="new-password" className="input" value={f.password} onChange={set('password')} /></div>
        <ErrorBox msg={err} />
        <button className="btn-primary !py-3" disabled={busy}>{busy ? 'Тіркеп жатыр…' : 'Тіркелу'}</button>
        <p className="text-center text-sm text-slate-500">Аккаунтыңыз бар ма? <Link to="/login" className="font-semibold text-brand-600">Кіру</Link></p>
      </form>
    </Shell>
  )
}
