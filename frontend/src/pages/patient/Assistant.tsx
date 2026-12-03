import { Fragment, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertTriangle, Bot, Phone, Send, Trash2 } from 'lucide-react'
import { Badge, Card, ErrorBox, PageHeader, toast } from '../../components/ui'
import { del, errorText, get, post, type ChatMessage } from '../../lib/api'
import { URGENCY } from '../../lib/format'

const SUGGESTIONS = ['Басым ауырады', 'Гемоглобин деген не?', 'Үш күн болды тамағым ауырады, қызу 38', 'Қан қысымын қалай дұрыс өлшеймін?', 'Кеудем қысып ауырады, тыныс тарылды']

/** Renders **bold** and line breaks from the assistant safely (no HTML injection). */
function Rich({ text }: { text: string }) {
  return <>{text.split('\n').map((line, i) => (
    <Fragment key={i}>{i > 0 && <br />}{line.replace(/^\s*[*-]\s+/, '• ').split(/(\*\*[^*]+\*\*)/g).map((part, j) => part.startsWith('**') ? <strong key={j}>{part.slice(2, -2)}</strong> : <Fragment key={j}>{part}</Fragment>)}</Fragment>
  ))}</>
}

export default function Assistant() {
  const [params, setParams] = useSearchParams()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const sentQuery = useRef(false)
  const [ai, setAi] = useState<{ mode: 'gemini' | 'demo'; model: string | null; lastError: string | null; python?: { up: boolean } } | null>(null)
  useEffect(() => { get<typeof ai>('/ai/status').then(setAi).catch(() => {}) }, [messages.length])

  useEffect(() => { get<ChatMessage[]>('/patient/ai/messages').then(setMessages).catch((e) => setErr(errorText(e))) }, [])
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [messages, busy])

  async function send(message: string) {
    const m = message.trim()
    if (!m || busy) return
    setErr(null); setText(''); setBusy(true)
    setMessages((x) => [...x, { role: 'user', content: m }])
    try {
      const r = await post<ChatMessage>('/patient/ai/chat', { message: m })
      setMessages((x) => [...x, r])
    } catch (e) { setErr(errorText(e)) } finally { setBusy(false) }
  }

  useEffect(() => {
    const q = params.get('q')
    if (q && !sentQuery.current) { sentQuery.current = true; setParams({}, { replace: true }); send(q) }
  }, [params]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <PageHeader title="AI медициналық көмекші" subtitle={<>Шағымды талдайды, нақтылаушы сұрақ қояды, талдау терминдерін түсіндіреді.{' '}
          {ai && (ai.mode === 'gemini'
            ? <span title={ai.lastError ?? ''}><Badge className={ai.lastError ? 'bg-amber-50 text-amber-700 ring-amber-200' : 'bg-emerald-50 text-emerald-700 ring-emerald-200'} >{ai.lastError ? `Gemini қолжетімсіз — демо жауап (${ai.lastError.slice(0, 60)})` : `Нақты AI: ${ai.model}`}</Badge></span>
            : <Badge className="bg-slate-100 text-slate-600 ring-slate-200">Демо режим (API кілтсіз)</Badge>)}
          {ai?.python?.up && <>{' '}<Badge className="bg-indigo-50 text-indigo-700 ring-indigo-200">+ Python ML моделі</Badge></>}</>}
        actions={messages.length > 0 && <button className="btn-secondary" onClick={async () => { await del('/patient/ai/messages'); setMessages([]); toast('Сөйлесу тазартылды') }}><Trash2 className="size-4" />Тазалау</button>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <Card className="flex h-[calc(100vh-15rem)] min-h-[28rem] flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6" aria-live="polite">
            {messages.length === 0 && (
              <div className="flex gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-600 text-white"><Bot className="size-5" /></span>
                <div className="max-w-[85%] rounded-2xl rounded-tl-md bg-slate-100 px-4 py-3 text-sm">
                  Сәлеметсіз бе! Мен AI Емхананың көмекшісімін. Белгілеріңізді өз сөзіңізбен жазыңыз — қай дәрігерге және қаншалықты тез бару керегін айтамын. Талдау нәтижесіндегі терминдерді де түсіндіремін.<br /><br />Мен <b>диагноз қоймаймын</b> және <b>дәрі тағайындамаймын</b>.
                </div>
              </div>
            )}
            {messages.map((m, i) => m.role === 'user' ? (
              <div key={i} className="flex justify-end"><div className="max-w-[85%] rounded-2xl rounded-tr-md bg-brand-600 px-4 py-3 text-sm text-white">{m.content}</div></div>
            ) : (
              <div key={i} className="flex gap-3">
                <span className={`grid size-9 shrink-0 place-items-center rounded-full text-white ${m.meta?.kind === 'emergency' ? 'bg-rose-600' : 'bg-brand-600'}`}>{m.meta?.kind === 'emergency' ? <AlertTriangle className="size-5" /> : <Bot className="size-5" />}</span>
                <div className={`max-w-[85%] rounded-2xl rounded-tl-md px-4 py-3 text-sm leading-relaxed ${m.meta?.kind === 'emergency' ? 'border border-rose-200 bg-rose-50 text-rose-900' : 'bg-slate-100'}`}>
                  {m.meta?.urgency && m.meta.kind === 'triage' && <Badge className={`mb-2 ${URGENCY[m.meta.urgency].cls}`}>{URGENCY[m.meta.urgency].label}</Badge>}
                  <Rich text={m.content} />
                  {m.meta?.actions && m.meta.actions.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {m.meta.actions.map((a) => a.to.startsWith('tel:')
                        ? <a key={a.to} href={a.to} className="btn-danger btn-sm"><Phone className="size-3.5" />{a.label}</a>
                        : <Link key={a.to} to={a.to} className="btn-primary btn-sm">{a.label}</Link>)}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {busy && <div className="flex gap-3"><span className="grid size-9 place-items-center rounded-full bg-brand-600 text-white"><Bot className="size-5" /></span><div className="rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-500">Жазып жатыр…</div></div>}
            <div ref={end} />
          </div>
          <div className="border-t border-slate-100 p-3 sm:p-4">
            <ErrorBox msg={err} />
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); send(text) }}>
              <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Белгілеріңізді немесе сұрағыңызды жазыңыз…" maxLength={1000} aria-label="Хабарлама" />
              <button className="btn-primary !px-4" disabled={busy || !text.trim()} aria-label="Жіберу"><Send className="size-4" /></button>
            </form>
          </div>
        </Card>
        <div className="grid content-start gap-4">
          <Card className="p-5">
            <p className="font-semibold">Үлгі сұрақтар</p>
            <div className="mt-3 flex flex-wrap gap-2">{SUGGESTIONS.map((s) => <button key={s} className="chip text-left" onClick={() => send(s)}>{s}</button>)}</div>
          </Card>
          <Card className="border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
            <p className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-4" />Маңызды</p>
            <p className="mt-2">AI көмекші дәрігерді алмастырмайды, диагноз қоймайды және ем тағайындамайды. Шұғыл белгілерде (кеуде ауыруы, тыныс тарылуы, есінен тану, инсульт белгілері) — дереу <b>103</b>.</p>
          </Card>
        </div>
      </div>
    </>
  )
}
