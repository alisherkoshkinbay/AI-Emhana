import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Bot, CalendarCheck, ClipboardList, FlaskConical, MapPin, Phone, ShieldCheck, Sparkles, Stethoscope } from 'lucide-react'
import HeroStack from '../components/HeroStack'
import { Logo } from '../components/Layout'
import MapView, { escapeHtml, type Pin } from '../components/MapView'
import { Badge, ErrorBox } from '../components/ui'
import { errorText, get, post, type Region, type TriageResult } from '../lib/api'
import { homeFor, useAuth } from '../lib/auth'
import { URGENCY, fmtWhen } from '../lib/format'

const EXAMPLES = ['Үш күн болды тамағым ауырады', 'Кеудем қысып ауырады, тыныс ала алмаймын', 'Тіземді соғып алдым, ісіп кетті', 'Давление 160 и сердцебиение']

const ROUTE = {
  call_103: { title: '103-ке қоңырау шалыңыз', text: 'Белгілер өмірге қауіпті жағдайды көрсетуі мүмкін. Онлайн жазылуды күтпеңіз.', cls: 'border-rose-200 bg-rose-50 text-rose-800' },
  trauma: { title: 'Травмпунктке барыңыз', text: 'Жарақат бүгін қаралуы керек. Жақын травмпункт немесе аурухананың қабылдау бөлімі.', cls: 'border-orange-200 bg-orange-50 text-orange-800' },
  today: { title: 'Бүгін дәрігерге көрініңіз', text: 'Жоспарлы кезекті күтпеңіз. Жағдай нашарласа — 103.', cls: 'border-orange-200 bg-orange-50 text-orange-800' },
  book: { title: 'Жоспарлы қабылдауға жазылыңыз', text: '103-ке қоңырау шалудың қажеті жоқ. Төменде ең ерте бос уақыттар.', cls: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
}

export default function Landing() {
  const { user } = useAuth()
  const nav = useNavigate()
  const [regions, setRegions] = useState<Region[]>([])
  const [region, setRegion] = useState('astana')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [r, setR] = useState<TriageResult | null>(null)
  const resultRef = useRef<HTMLDivElement>(null)
  useEffect(() => { get<Region[]>('/regions').then(setRegions).catch(() => {}) }, [])

  async function run(symptoms = text) {
    setErr(null); setBusy(true)
    try {
      setR(await post<TriageResult>('/triage', { symptoms, regionCode: region }))
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
    } catch (e) { setErr(errorText(e)) } finally { setBusy(false) }
  }

  const pins = useMemo<Pin[]>(() => {
    if (!r) return []
    const out: Pin[] = [{ id: 'me', kind: 'me', lat: r.location.lat, lon: r.location.lon, title: 'Сіз', html: escapeHtml(r.location.regionName ?? 'Сіз') }]
    for (const o of r.options) out.push({ id: `o${o.doctorId}`, kind: o.doctorId === r.earliestId ? 'best' : 'partner', lat: o.lat, lon: o.lon, title: o.clinicName,
      label: o.nextFree ? fmtWhen(o.nextFree).split(',')[0] : '—', html: `<b>${escapeHtml(o.clinicName)}</b><br>${escapeHtml(o.doctorName)}` })
    return out
  }, [r])

  const goBook = (doctorId: number) => {
    const target = `/patient/doctors?book=${doctorId}&specialty=${r?.specialty ?? ''}`
    nav(user?.role === 'PATIENT' ? target : `/login?next=${encodeURIComponent(target)}`)
  }

  return (
    <div className="min-h-screen bg-[#060913]">
      <div className="relative isolate">
      <div className="bg-mountains pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[340px] sm:h-[420px]" aria-hidden />
      <div className="pointer-events-none absolute inset-x-0 top-[38%] -z-20 h-[420px] overflow-hidden [perspective:700px]" aria-hidden>
        <div className="absolute -inset-x-1/2 top-0 h-[900px] origin-top [transform:rotateX(68deg)] bg-[linear-gradient(rgb(143_178_255/.14)_1px,transparent_1px),linear-gradient(90deg,rgb(143_178_255/.14)_1px,transparent_1px)] bg-[size:64px_64px]" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,#060913,transparent_35%,transparent_60%,#060913)]" />
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-24 bg-gradient-to-t from-slate-50/0 to-transparent" aria-hidden />
      <header className="sticky top-0 z-[1000] border-b border-slate-200/60 bg-slate-50/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 text-lg font-bold"><Logo />AI Емхана</Link>
          <nav className="ml-auto hidden items-center gap-1 text-sm font-medium text-slate-600 md:flex">
            <a href="#check" className="rounded-lg px-3 py-2 hover:bg-slate-100">Тексеру</a>
            <Link to="/clinics" className="rounded-lg px-3 py-2 hover:bg-slate-100">Жақын емханалар</Link>
            <a href="#features" className="rounded-lg px-3 py-2 hover:bg-slate-100">Мүмкіндіктер</a>
            <a href="#how" className="rounded-lg px-3 py-2 hover:bg-slate-100">Қалай жұмыс істейді</a>
          </nav>
          {user ? <Link to={homeFor(user.role)} className="btn-primary ml-auto md:ml-2">Кабинетім<ArrowRight className="size-4" /></Link>
            : <div className="ml-auto flex gap-2 md:ml-2"><Link to="/login" className="btn-secondary">Кіру</Link><Link to="/register" className="btn-primary">Тіркелу</Link></div>}
        </div>
      </header>

      <section className="mx-auto grid max-w-7xl items-center gap-10 overflow-x-clip px-4 pb-44 pt-12 sm:px-6 sm:pb-56 lg:grid-cols-2 lg:pt-16">
        <div>
          <Badge className="bg-brand-50 text-brand-700 ring-brand-200"><Sparkles className="size-3.5" />Қазақстанның 20 өңірі бойынша</Badge>
          <h1 className="mt-4 text-5xl font-extrabold tracking-tight sm:text-6xl"><span className="bg-gradient-to-br from-brand-500 to-brand-700 bg-clip-text text-transparent">AI</span> Емхана</h1>
          <p className="mt-4 text-xl font-semibold sm:text-2xl">Денсаулығыңыз — бір платформада</p>
          <p className="mt-3 max-w-xl text-slate-600">Дәрігерге онлайн жазылу, медициналық карта, талдау нәтижелері және AI көмекші. Белгілеріңізді жазыңыз — жүйе қайда бару керегін айтып, жақын емханалардың ішінен ең ерте бос уақытты табады.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href="#check" className="btn-primary !px-6 !py-3">Белгіні тексеру<ArrowRight className="size-4" /></a>
            <Link to="/clinics" className="btn-secondary !px-6 !py-3"><MapPin className="size-4" />Жақын емхананы табу</Link>
          </div>
          <div className="mt-8 grid max-w-xl grid-cols-3 gap-3">
            {[[<MapPin key="a" />, '20 өңір', 'бүкіл ел'], [<CalendarCheck key="b" />, 'Онлайн', 'жазылу 24/7'], [<ShieldCheck key="c" />, 'Қауіпсіз', 'диагноз қоймайды']].map(([i, t, s]) => (
              <div key={String(t)} className="card flex min-w-0 flex-col items-start gap-2 p-3 sm:flex-row sm:items-center sm:gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 [&>svg]:size-5">{i}</span>
                <span><span className="block text-sm font-bold">{t}</span><span className="block text-xs text-slate-500">{s}</span></span>
              </div>
            ))}
          </div>
        </div>
        <div className="relative"><HeroStack /></div>
      </section>

      </div>

      <section id="check" className="relative mx-auto -mt-36 max-w-7xl scroll-mt-20 px-4 sm:-mt-44 sm:px-6">
        <div className="card grid gap-6 p-6 lg:grid-cols-[1fr_1.4fr] lg:p-8">
          <div>
            <span className="grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-600"><Bot className="size-6" /></span>
            <h2 className="mt-4 text-2xl font-bold">Қайда бару керек?</h2>
            <p className="mt-2 text-sm text-slate-600">Белгілерді өз сөзіңізбен жазыңыз — қазақша, орысша немесе аралас. AI шұғылдықты анықтап, маманды ұсынады және өңіріңіздегі емханаларды бос уақыты бойынша салыстырады.</p>
            <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Жүйе диагноз қоймайды. Шұғыл белгілерді (инсульт, инфаркт, тыныс тарылуы) нақты ережелер анықтайды.</p>
          </div>
          <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); run() }}>
            <div>
              <label className="label" htmlFor="region">Қай жердесіз?</label>
              <select id="region" className="input" value={region} onChange={(e) => setRegion(e.target.value)}>
                {regions.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="sym">Не мазалайды?</label>
              <textarea id="sym" className="input min-h-24" value={text} onChange={(e) => setText(e.target.value)} placeholder="Мысалы: кеше кешке басым қатты ауырып, жарыққа қарай алмаймын" />
            </div>
            <div className="flex flex-wrap gap-2">{EXAMPLES.map((x) => <button type="button" key={x} className="chip" onClick={() => { setText(x); run(x) }}>{x}</button>)}</div>
            <ErrorBox msg={err} />
            <button className="btn-primary !py-3" disabled={busy || text.trim().length < 3}>{busy ? 'Талдап жатыр…' : 'Қайда бару керегін анықтау'}<ArrowRight className="size-4" /></button>
          </form>
        </div>

        <div ref={resultRef} className="scroll-mt-20">
          {r && (
            <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.3fr]">
              <div className="grid content-start gap-4">
                <div className={`rounded-2xl border p-5 ${ROUTE[r.route].cls}`}>
                  <p className="text-lg font-bold">{ROUTE[r.route].title}</p>
                  <p className="mt-1 text-sm">{ROUTE[r.route].text}</p>
                  {r.route === 'call_103' && <a href="tel:103" className="btn-danger mt-3"><Phone className="size-4" />103</a>}
                </div>
                <div className="card p-5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm text-slate-500">Ұсынылатын маман</p>
                    <Badge className={URGENCY[r.urgency].cls}>{URGENCY[r.urgency].label}</Badge>
                  </div>
                  <p className="mt-1 text-2xl font-bold">{r.route === 'call_103' ? 'Жедел жәрдем' : r.specialtyName}</p>
                  {(r.redFlags.length ? r.redFlags : r.reasons).length > 0 && (
                    <ul className="mt-3 flex flex-wrap gap-1.5">{(r.redFlags.length ? r.redFlags : r.reasons).map((x) => <li key={x} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs">{x}</li>)}</ul>
                  )}
                  {r.route !== 'call_103' && (
                    <div className="mt-4 grid gap-1.5">
                      {r.top3.map((t) => (
                        <div key={t.code} className="grid grid-cols-[8.5rem_1fr_2.5rem] items-center gap-2 text-xs">
                          <span>{t.name}</span><span className="h-1.5 overflow-hidden rounded bg-slate-100"><span className="block h-full rounded bg-brand-600" style={{ width: `${Math.round(t.score * 100)}%` }} /></span><span className="text-right text-slate-500">{Math.round(t.score * 100)}%</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {r.models && <p className="mt-3 text-xs text-slate-500">Модель: <span className="font-medium text-slate-700">{r.models.join(' + ')}</span></p>}
                  <p className="mt-3 border-t border-dashed border-slate-200 pt-3 text-xs text-slate-500">Бұл диагноз емес — тек қай дәрігерге және қаншалықты тез бару керегін анықтауға көмек.</p>
                </div>
              </div>
              <div className="grid content-start gap-4">
                {r.route !== 'call_103' && <MapView center={[r.location.lat, r.location.lon]} zoom={11} pins={pins} height={300} />}
                {r.daysSaved && (
                  <div className="flex gap-3 rounded-2xl bg-[linear-gradient(180deg,#6b9bff,#3a6ff2_55%,#2c5ee0)] shadow-[inset_0_1px_0_rgb(255_255_255/.4),0_6px_0_#1b3b9e,0_18px_30px_-12px_rgb(58_111_242/.6)] p-4 text-white">
                    <Sparkles className="size-5 shrink-0" />
                    <p className="text-sm">Ең жақын емханадан гөрі <b>{r.options.find((o) => o.doctorId === r.earliestId)?.clinicName}</b> емханасында <b>{Math.round(r.daysSaved)} күн ерте</b> қабылдайды.</p>
                  </div>
                )}
                {r.outOfArea && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Сіздің өңірде желіге қосылған емхана әзірге жоқ — төменде ең жақын емханалар.</p>}
                <ul className="grid gap-2">
                  {r.options.map((o) => (
                    <li key={o.doctorId} className={`card flex flex-wrap items-center gap-3 p-4 ${o.doctorId === r.earliestId ? 'ring-2 ring-brand-500' : ''}`}>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{o.clinicName}
                          {o.doctorId === r.earliestId && <Badge className="ml-2 bg-brand-600 text-white ring-brand-600">Ең ерте</Badge>}
                          {o.doctorId === r.nearestId && <Badge className="ml-2 bg-slate-100 text-slate-600 ring-slate-200">Ең жақын</Badge>}
                        </p>
                        <p className="text-sm text-slate-600">{o.doctorName}</p>
                        <p className="text-xs text-slate-500">{o.clinicAddress}, {o.distanceKm} км</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold">{o.nextFree ? fmtWhen(o.nextFree) : 'Бос орын жоқ'}</p>
                        <button className="btn-primary btn-sm mt-1.5" disabled={!o.nextFree} onClick={() => goBook(o.doctorId)}>Жазылу</button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </section>

      <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-4 pt-16 sm:px-6">
        <h2 className="text-2xl font-bold">Бір платформада барлығы</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [<Stethoscope key="1" />, 'Онлайн жазылу', 'Дәрігерді мамандығы, өңірі, аты бойынша іздеп, бос уақытқа жазылу, ауыстыру, болдырмау.'],
            [<ClipboardList key="2" />, 'Медициналық карта', 'Барлық қабылдаулар, диагноздар, дәрігер қорытындылары мен тағайындаулары бір жерде.'],
            [<FlaskConical key="3" />, 'Талдау нәтижелері', 'Нормамен салыстыру, динамика графигі және терминдерді AI-мен түсіндіру.'],
            [<Bot key="4" />, 'AI көмекші', 'Нақтылаушы сұрақтар, маман ұсынысы, шұғыл белгіде — 103. Диагноз қоймайды.'],
          ].map(([i, t, s]) => (
            <div key={String(t)} className="card p-5">
              <span className="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand-600 [&>svg]:size-5">{i}</span>
              <p className="mt-3 font-bold">{t}</p><p className="mt-1 text-sm text-slate-600">{s}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="how" className="mx-auto max-w-7xl scroll-mt-20 px-4 pt-16 sm:px-6">
        <h2 className="text-2xl font-bold">Қалай жұмыс істейді</h2>
        <ol className="mt-5 grid gap-4 md:grid-cols-4">
          {[
            ['Белгіні жазыңыз', 'Не мазалайтынын өз сөзіңізбен жазыңыз. AI қай маманға және қаншалықты тез бару керегін айтады.'],
            ['Емхананы таңдаңыз', 'Жақын емханалар қашықтығы мен ең ерте бос уақыты бойынша көрсетіледі.'],
            ['Онлайн жазылыңыз', 'Бос уақытты таңдаңыз. Қажет болса — ауыстырыңыз не болдырмаңыз.'],
            ['Нәтижені алыңыз', 'Дәрігер қорытындысы мен талдау нәтижелері кабинетіңізге келеді, хабарлама жіберіледі.'],
          ].map(([t, d], i) => (
            <li key={t} className="card p-5">
              <span className="grid size-9 place-items-center rounded-xl bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
              <p className="mt-3 font-bold">{t}</p><p className="mt-1 text-sm text-slate-600">{d}</p>
            </li>
          ))}
        </ol>
        <div className="card mt-4 flex flex-wrap items-center gap-x-8 gap-y-3 p-6">
          <div className="min-w-0 flex-1 basis-72">
            <p className="text-lg font-bold">Емханалар мен зертханаларға</p>
            <p className="mt-1 text-sm text-slate-600">Дәрігерлер мен кесте файлмен бір рет жүктеледі, зертхана нәтижені өз жүйесінен жібереді — қызметкерлер деректі қайта енгізбейді. Әкімші жүктемені, келмей қалғандарды және кім қай картаны ашқанын көреді.</p>
          </div>
          <Link to="/login" className="btn-secondary">Кабинетке кіру<ArrowRight className="size-4" /></Link>
        </div>
        <div className="mt-10 flex flex-wrap items-center gap-6 rounded-3xl bg-[linear-gradient(135deg,#1d3a8a,#0d1326)] border border-[#8fb2ff1f] p-8 text-white">
          <ShieldCheck className="size-12 text-emerald-300" />
          <div className="min-w-0 flex-1">
            <p className="text-xl font-bold">Деректеріңіз қорғалған</p>
            <p className="mt-1 text-sm text-brand-100">Құпиясөздер bcrypt арқылы хэштеледі, кіру — JWT, әр рөл тек өзіне рұқсат етілген деректерді көреді. Дәрігер тек өз пациенттерінің картасын ашады.</p>
          </div>
          <div className="grid gap-1 text-xs"><span className="text-brand-200">Демо кіру</span>
            {['patient@emhana.kz / Patient123', 'doctor@emhana.kz / Doctor123', 'lab@emhana.kz / Lab12345', 'admin@emhana.kz / Admin123'].map((x) => <code key={x} className="rounded bg-white/10 px-2 py-1">{x}</code>)}
          </div>
        </div>
      </section>
      <footer className="mx-auto mt-12 flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 pb-10 text-sm text-slate-500 sm:px-6">
        <span className="flex items-center gap-2 font-semibold text-ink"><Logo className="size-7" />AI Емхана</span>
        <span>Оқу жобасы. Барлық деректер — тестілік. Шұғыл жағдайда — 103.</span>
      </footer>
    </div>
  )
}
