/**
 * In-browser API: the real backend routes (backend/src/routes/*) run here against PGlite.
 * The frontend's api() calls window.__emhanaApi instead of fetch() when this is installed.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import '../../backend/src/lib/zod-kk'
import { run, RouterImpl } from './shims/express'
import { runMigrations } from './db-client'
import { seedIfEmpty } from '../../backend/src/db/seed'
import { errorHandler } from '../../backend/src/middleware/error'
import { authRouter } from '../../backend/src/routes/auth'
import { catalogRouter } from '../../backend/src/routes/catalog'
import { patientRouter } from '../../backend/src/routes/patient'
import { doctorRouter } from '../../backend/src/routes/doctor'
import { adminRouter } from '../../backend/src/routes/admin'
import { labRouter } from '../../backend/src/routes/lab'
import { notificationsRouter } from '../../backend/src/routes/notifications'
import { llmStatus } from '../../backend/src/services/llm'
import { pythonStatus } from '../../backend/src/services/ml-client'

const app = new RouterImpl()
app.get('/api/health', (_q: any, s: any) => s.json({ status: 'ok', database: 'pglite (browser)', ai: 'demo' }))
app.get('/api/ai/status', (_q: any, s: any) => s.json({ ...llmStatus(), python: pythonStatus() }))
app.use('/api/auth', authRouter as any)
app.use('/api', catalogRouter as any)
app.use('/api/patient', patientRouter as any)
app.use('/api/doctor', doctorRouter as any)
app.use('/api/admin', adminRouter as any)
app.use('/api/lab', labRouter as any)
app.use('/api/notifications', notificationsRouter as any)

const ready = (async () => { await runMigrations(); await seedIfEmpty() })()
let queue: Promise<unknown> = Promise.resolve()

async function handle(method: string, url: string, body: unknown, token: string | null) {
  await ready
  const u = new URL(url, 'http://demo')
  const req: any = {
    method, path: u.pathname, params: {}, query: Object.fromEntries(u.searchParams), headers: token ? { authorization: `Bearer ${token}` } : {},
    body: body === undefined ? {} : JSON.parse(JSON.stringify(body)),
  }
  req.header = (n: string) => req.headers[n.toLowerCase()]
  const res: any = { statusCode: 200, body: undefined, ended: false, status(c: number) { this.statusCode = c; return this }, json(b: unknown) { this.body = b; this.ended = true; return this } }
  const out = await run(app, req, res, u.pathname)
  if (out === 'unhandled' && !res.ended) res.status(404).json({ error: 'Табылмады' })
  else if (out && out !== 'unhandled') errorHandler(out as any, req, res, () => {})
  return { status: res.statusCode, data: res.body === undefined ? null : JSON.parse(JSON.stringify(res.body)) }
}

(window as any).__emhanaRealApi = (method: string, url: string, body: unknown, token: string | null) => {
  const p = queue.then(() => handle(method, url, body, token))   // one request at a time, like a single DB connection
  queue = p.catch(() => {})
  return p
}
;(window as any).__emhanaReady = ready
