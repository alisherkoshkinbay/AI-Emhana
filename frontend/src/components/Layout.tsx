import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import {
  Bell, Bot, CalendarDays, ClipboardList, FlaskConical, HeartPulse, LayoutDashboard, LogOut, MapPinned, Menu, Search,
  Stethoscope, UserCog, UserRound, Users, X, FileUp, PenLine, ShieldCheck,
} from 'lucide-react'
import { get, post, type Notification, type Role } from '../lib/api'
import { ROLE_NAME, useAuth } from '../lib/auth'

const NAV: Record<Role, { to: string; label: string; icon: ReactNode; end?: boolean }[]> = {
  PATIENT: [
    { to: '/patient', label: 'Басты бет', icon: <LayoutDashboard />, end: true },
    { to: '/patient/doctors', label: 'Дәрігерлер', icon: <Stethoscope /> },
    { to: '/patient/clinics', label: 'Жақын емханалар', icon: <MapPinned /> },
    { to: '/patient/appointments', label: 'Жазылуларым', icon: <CalendarDays /> },
    { to: '/patient/records', label: 'Медициналық карта', icon: <ClipboardList /> },
    { to: '/patient/labs', label: 'Талдау нәтижелері', icon: <FlaskConical /> },
    { to: '/patient/assistant', label: 'AI көмекші', icon: <Bot /> },
    { to: '/patient/profile', label: 'Профиль', icon: <UserRound /> },
  ],
  DOCTOR: [
    { to: '/doctor', label: 'Басты бет', icon: <LayoutDashboard />, end: true },
    { to: '/doctor/schedule', label: 'Қабылдау кестесі', icon: <CalendarDays /> },
    { to: '/doctor/patients', label: 'Пациенттерім', icon: <Users /> },
  ],
  ADMIN: [
    { to: '/admin', label: 'Статистика', icon: <LayoutDashboard />, end: true },
    { to: '/admin/patients', label: 'Пациенттер', icon: <Users /> },
    { to: '/admin/doctors', label: 'Дәрігерлер', icon: <Stethoscope /> },
    { to: '/admin/accounts', label: 'Аккаунттар', icon: <UserCog /> },
    { to: '/admin/appointments', label: 'Қабылдаулар', icon: <CalendarDays /> },
    { to: '/admin/import', label: 'Деректерді жүктеу', icon: <FileUp /> },
    { to: '/admin/audit', label: 'Аудит журналы', icon: <ShieldCheck /> },
  ],
  LAB: [
    { to: '/lab', label: 'Басты бет', icon: <LayoutDashboard />, end: true },
    { to: '/lab/enter', label: 'Нәтиже енгізу', icon: <PenLine /> },
    { to: '/lab/import', label: 'Файлмен жүктеу', icon: <FileUp /> },
  ],
}

const SEARCH: Record<Role, { placeholder: string; to: string }> = {
  PATIENT: { placeholder: 'Дәрігер немесе емхана іздеу…', to: '/patient/doctors' },
  DOCTOR: { placeholder: 'Пациентті аты немесе телефоны бойынша іздеу…', to: '/doctor/patients' },
  ADMIN: { placeholder: 'Аккаунт іздеу: аты, email, телефон…', to: '/admin/accounts' },
  LAB: { placeholder: 'Пациентті іздеу: аты, email, телефон…', to: '/lab/enter' },
}

export function Logo({ className = 'size-9' }: { className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-xl bg-[linear-gradient(145deg,#5f90ff,#2c5ee0)] text-white shadow-md shadow-brand-600/30 ${className}`}>
      <HeartPulse className="size-[55%]" />
    </span>
  )
}

export default function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const nav = useNavigate()
  if (!user) return null
  const items = NAV[user.role]

  return (
    <div className="min-h-screen bg-gradient-to-b from-brand-50/60 to-slate-50">
      {/* sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-[1100] flex w-72 flex-col border-r border-slate-200/70 bg-slate-50/95 px-4 py-5 backdrop-blur transition-transform lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center justify-between px-2">
          <Link to="/" className="flex items-center gap-2.5 text-lg font-bold"><Logo />AI Емхана</Link>
          <button className="btn-ghost btn-sm lg:hidden" onClick={() => setOpen(false)} aria-label="Мәзірді жабу"><X className="size-4" /></button>
        </div>
        <p className="mt-8 px-3 text-xs font-semibold text-slate-400">{ROLE_NAME[user.role]} мәзірі</p>
        <nav className="mt-2 flex flex-col gap-1">
          {items.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.end} onClick={() => setOpen(false)}
              className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition [&>svg]:size-[18px] ${isActive ? 'bg-brand-600 text-white shadow-md shadow-brand-600/25' : 'text-slate-600 hover:bg-brand-50 hover:text-brand-700'}`}>
              {i.icon}{i.label}
              {i.to.endsWith('assistant') && <span className="ml-auto rounded-md bg-brand-100 px-1.5 py-0.5 text-[10px] font-bold text-brand-700">AI</span>}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto rounded-2xl bg-[linear-gradient(180deg,#6b9bff,#3a6ff2_55%,#2c5ee0)] shadow-[inset_0_1px_0_rgb(255_255_255/.4),0_6px_0_#1b3b9e,0_18px_30px_-12px_rgb(58_111_242/.6)] p-4 text-white">
          <p className="text-sm font-semibold">Шұғыл жағдай ма?</p>
          <p className="mt-1 text-xs text-brand-100">Кеуде ауыруы, тыныс тарылуы, есінен тану — онлайн жазылуды күтпеңіз.</p>
          <a href="tel:103" className="mt-3 inline-flex rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-brand-700">103-ке қоңырау</a>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-[1050] bg-black/60 lg:hidden" onClick={() => setOpen(false)} />}

      <div className="lg:pl-72">
        {/* topbar */}
        <header className="sticky top-0 z-[1000] flex items-center gap-3 border-b border-slate-200/70 bg-slate-50/80 px-4 py-3 backdrop-blur sm:px-6">
          <button className="btn-ghost btn-sm lg:hidden" onClick={() => setOpen(true)} aria-label="Мәзір"><Menu className="size-5" /></button>
          <form className="relative hidden max-w-md flex-1 sm:block" onSubmit={(e) => {
            e.preventDefault()
            const q = new FormData(e.currentTarget).get('q')?.toString().trim() ?? ''
            nav(`${SEARCH[user.role].to}${q ? `?q=${encodeURIComponent(q)}` : ''}`)
          }}>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input name="q" maxLength={60} className="input bg-slate-50 pl-9" placeholder={SEARCH[user.role].placeholder} aria-label="Іздеу" />
          </form>
          <div className="ml-auto flex items-center gap-2">
            <Notifications />
            <ProfileMenu name={user.fullName} role={ROLE_NAME[user.role]} profileTo={user.role === 'PATIENT' ? '/patient/profile' : undefined}
              onLogout={() => { logout(); nav('/login') }} />
          </div>
        </header>
        <div className="bg-mountains pointer-events-none fixed inset-x-0 bottom-0 -z-0 h-72 opacity-[.22] lg:left-72" aria-hidden />
        <main className="relative mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">{children}</main>
      </div>
    </div>
  )
}

function useOutside(ref: React.RefObject<HTMLElement | null>, onOut: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onOut() }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [ref, onOut])
}

function Notifications() {
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<{ items: Notification[]; unread: number }>({ items: [], unread: 0 })
  const ref = useRef<HTMLDivElement>(null)
  const nav = useNavigate()
  const load = () => get<{ items: Notification[]; unread: number }>('/notifications').then(setData).catch(() => {})
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t) }, [])
  useOutside(ref, () => setOpen(false))

  return (
    <div className="relative" ref={ref}>
      <button className="btn-ghost relative !p-2.5" onClick={() => setOpen((o) => !o)} aria-label={`Хабарламалар, оқылмаған ${data.unread}`}>
        <Bell className="size-5" />
        {data.unread > 0 && <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">{data.unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="font-semibold">Хабарламалар</p>
            {data.unread > 0 && <button className="text-xs font-semibold text-brand-600 hover:underline" onClick={async () => { await post('/notifications/read-all'); load() }}>Барлығын оқылды деу</button>}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {data.items.length === 0 && <li className="p-6 text-center text-sm text-slate-500">Хабарлама жоқ</li>}
            {data.items.map((n) => (
              <li key={n.id}>
                <button className={`flex w-full gap-3 px-4 py-3 text-left hover:bg-slate-50 ${n.isRead ? '' : 'bg-brand-50/50'}`} onClick={async () => {
                  if (!n.isRead) await post(`/notifications/${n.id}/read`)
                  setOpen(false); load()
                  if (n.link) nav(n.link)
                }}>
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.isRead ? 'bg-transparent' : 'bg-brand-600'}`} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{n.title}</span>
                    {n.body && <span className="block truncate text-xs text-slate-500">{n.body}</span>}
                    <span className="block text-[11px] text-slate-400">{n.createdAt.slice(0, 16).replace('T', ' ')}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function ProfileMenu({ name, role, profileTo, onLogout }: { name: string; role: string; profileTo?: string; onLogout: () => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useOutside(ref, () => setOpen(false))
  const initials = name.split(' ').map((p) => p[0]).slice(0, 2).join('')
  return (
    <div className="relative" ref={ref}>
      <button className="flex items-center gap-2.5 rounded-xl p-1.5 pr-3 hover:bg-slate-100" onClick={() => setOpen((o) => !o)} aria-haspopup="menu">
        <span className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-brand-100 to-brand-200 text-sm font-bold text-brand-700">{initials}</span>
        <span className="hidden text-left sm:block"><span className="block text-sm font-semibold leading-tight">{name}</span><span className="block text-xs text-slate-500">{role}</span></span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 p-1.5 shadow-2xl">
          {profileTo && <Link role="menuitem" to={profileTo} onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-slate-50"><UserRound className="size-4" />Профиль</Link>}
          <button role="menuitem" onClick={onLogout} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-rose-600 hover:bg-rose-50"><LogOut className="size-4" />Шығу</button>
        </div>
      )}
    </div>
  )
}
