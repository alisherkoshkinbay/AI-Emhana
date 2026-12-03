/**
 * Browser version of backend/src/db/client.ts: the same Drizzle schema on PGlite (PostgreSQL compiled to WASM).
 * Data is kept in the browser (IndexedDB); if that is not allowed, in memory.
 */
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import * as schema from '../../backend/src/db/schema'

const migrations = import.meta.glob('../../backend/drizzle/*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

/** The PostgreSQL file system shipped as a gzip+base64 module (decompressed by the browser). */
async function fsBundle() {
  if (typeof DecompressionStream === 'undefined') throw new Error('браузер нұсқасы тым ескі')
  const { default: b64 } = await import('./pglite-data')
  const text = atob(b64)
  const bin = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) bin[i] = text.charCodeAt(i)
  return new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).blob()
}

/** Some phone browsers block storage in embedded pages, or never answer indexedDB.open: check quickly first. */
function storageWorks(ms = 3000): Promise<boolean> {
  return new Promise((done) => {
    try {
      const timer = setTimeout(() => done(false), ms)
      const req = indexedDB.open('ai-emhana-probe')
      req.onsuccess = () => { clearTimeout(timer); req.result.close(); done(true) }
      req.onerror = req.onblocked = () => { clearTimeout(timer); done(false) }
    } catch { done(false) }
  })
}
const timeout = (ms: number) => new Promise<never>((_, fail) => setTimeout(() => fail(new Error('timeout')), ms))

async function open() {
  const bundle = await fsBundle()
  if (await storageWorks()) {
    try {
      const c = new PGlite('idb://ai-emhana-demo-v1', { fsBundle: bundle })
      await Promise.race([c.waitReady, timeout(45_000)])
      return c
    } catch { /* storage refused or stuck: keep this visit's data in memory instead */ }
  }
  const c = new PGlite({ fsBundle: bundle }); await c.waitReady; return c
}
const client = await open()
export const db = drizzle(client, { schema })
export const dbKind = 'pglite'
export const MIGRATIONS = ''

export async function runMigrations() {
  const r = await client.query<{ t: string | null }>("select to_regclass('public.users')::text as t")
  if (r.rows[0]?.t) return
  for (const file of Object.keys(migrations).sort())
    for (const stmt of migrations[file].split('--> statement-breakpoint')) if (stmt.trim()) await client.exec(stmt)
}
export async function closeDb() { /* keep the browser database open */ }
/** "Reset demo" button: wipe and re-create. */
export async function resetDb() { await client.exec('drop schema public cascade; create schema public;'); await runMigrations() }
