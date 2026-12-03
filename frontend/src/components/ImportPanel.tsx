import { useRef, useState, type ReactNode } from 'react'
import { CheckCircle2, Download, FileUp, ShieldCheck, XCircle } from 'lucide-react'
import { ApiError, post } from '../lib/api'
import { Badge, ErrorBox, toast } from './ui'

export interface ImportResult {
  total: number; valid: number; saved: number; errors: { line: number; message: string }[]
  preview: Record<string, unknown>[]; patients?: number; accounts?: { fullName: string; email: string; tempPassword: string }[]
}

/**
 * CSV upload in two steps: 1) check (dry run) -> preview + row errors, 2) save (all-or-nothing on the server).
 * Excel: «Файл → Сохранить как → CSV (разделители — точка с запятой)» — both ; and , work.
 */
export default function ImportPanel({ endpoint, extra = {}, template, templateName, columns, renderRow, onSaved }: {
  endpoint: string; extra?: Record<string, unknown>; template: string; templateName: string
  columns: string[]; renderRow: (r: Record<string, unknown>) => ReactNode[]; onSaved?: (r: ImportResult) => ReactNode
}) {
  const [csv, setCsv] = useState<string | null>(null)
  const [fileName, setFileName] = useState('')
  const [res, setRes] = useState<ImportResult | null>(null)
  const [saved, setSaved] = useState<ImportResult | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  async function check(text: string) {
    setErr(null); setRes(null); setSaved(null); setBusy(true)
    try { setRes(await post<ImportResult>(endpoint, { ...extra, csv: text, dryRun: true })) }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Файлды тексеру мүмкін болмады') } finally { setBusy(false) }
  }
  async function load(f: File | undefined) {
    if (!f) return
    if (f.size > 2_500_000) { setErr('Файл тым үлкен (2,5 МБ-қа дейін)'); return }
    if (/\.xlsx?$/i.test(f.name)) { setErr('Excel файлын «CSV» ретінде сақтаңыз: Файл → Сақтау → CSV (UTF-8).'); return }
    const text = await f.text()
    setCsv(text); setFileName(f.name); check(text)
  }
  async function save() {
    if (!csv) return
    setBusy(true); setErr(null)
    try { const r = await post<ImportResult>(endpoint, { ...extra, csv, dryRun: false }); setSaved(r); setRes(null); toast(`${r.saved} жазба сақталды`) }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Сақтау мүмкін болмады') } finally { setBusy(false) }
  }
  const download = () => {
    const url = URL.createObjectURL(new Blob(['﻿' + template], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a'); a.href = url; a.download = templateName; a.click(); URL.revokeObjectURL(url)
  }

  return (
    <div className="grid gap-4">
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); load(e.dataTransfer.files[0]) }}
        className={`card flex flex-col items-center gap-3 border-2 border-dashed p-8 text-center transition ${drag ? 'border-brand-500 bg-brand-50' : 'border-slate-300'}`}>
        <span className="grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-600"><FileUp className="size-7" /></span>
        <div><p className="font-bold">CSV файлды осында сүйреңіз немесе таңдаңыз</p>
          <p className="mt-1 text-sm text-slate-500">Excel-де: Файл → Сақтау → CSV. Бағандар: <code className="rounded bg-slate-100 px-1">{template.split(/\r?\n/)[0]}</code></p></div>
        <div className="flex flex-wrap justify-center gap-2">
          <button className="btn-primary" onClick={() => input.current?.click()} disabled={busy}><FileUp className="size-4" />Файл таңдау</button>
          {!import.meta.env.VITE_DEMO && <button className="btn-secondary" onClick={download}><Download className="size-4" />Үлгіні жүктеп алу</button>}
          <button className="btn-ghost" onClick={() => { setCsv(template); setFileName(templateName); check(template) }} disabled={busy}>Үлгімен сынап көру</button>
        </div>
        <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { load(e.target.files?.[0]); e.target.value = '' }} />
        {fileName && <p className="text-xs text-slate-500">Файл: <b>{fileName}</b></p>}
      </div>
      <ErrorBox msg={err} />
      {busy && <p className="text-sm text-slate-500">Тексеріліп жатыр…</p>}

      {res && (
        <div className="card p-5">
          <div className="flex flex-wrap items-center gap-3">
            <p className="font-bold">Тексеру нәтижесі</p>
            <Badge className="bg-slate-100 text-slate-700 ring-slate-200">Барлығы {res.total} жол</Badge>
            <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-200"><CheckCircle2 className="size-3.5" />Дұрыс {res.valid}</Badge>
            {res.errors.length > 0 && <Badge className="bg-rose-50 text-rose-700 ring-rose-200"><XCircle className="size-3.5" />Қате {res.errors.length}</Badge>}
            <button className="btn-primary ml-auto" disabled={busy || res.errors.length > 0 || res.valid === 0} onClick={save}>{res.valid} жазбаны сақтау</button>
          </div>
          {res.errors.length > 0 && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3">
              <p className="text-sm font-semibold text-rose-800">Қате жолдарды файлда түзетіп, қайта жүктеңіз. Қате бар кезде ештеңе сақталмайды.</p>
              <ul className="mt-2 grid max-h-48 gap-1 overflow-y-auto text-sm text-rose-700">
                {res.errors.map((e) => <li key={e.line}><b>{e.line}-жол:</b> {e.message}</li>)}
              </ul>
            </div>
          )}
          {res.preview.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[560px]">
                <thead><tr className="border-b border-slate-100"><th className="table-head">Жол</th>{columns.map((c) => <th key={c} className="table-head">{c}</th>)}</tr></thead>
                <tbody>{res.preview.slice(0, 50).map((r) => (
                  <tr key={String(r.line)} className="border-b border-slate-50"><td className="table-cell text-slate-400">{String(r.line)}</td>{renderRow(r).map((c, i) => <td key={i} className="table-cell">{c}</td>)}</tr>
                ))}</tbody>
              </table>
              {res.preview.length > 50 && <p className="mt-2 text-xs text-slate-500">…және тағы {res.preview.length - 50} жол</p>}
            </div>
          )}
        </div>
      )}
      {saved && (
        <div className="card border-emerald-200 p-5">
          <p className="flex items-center gap-2 font-bold text-emerald-700"><ShieldCheck className="size-5" />{saved.saved} жазба сақталды{saved.patients ? `, ${saved.patients} пациентке хабарлама жіберілді` : ''}</p>
          {onSaved?.(saved)}
        </div>
      )}
    </div>
  )
}
