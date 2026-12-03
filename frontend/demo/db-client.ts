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
  const { default: b64 } = await import('./pglite-data')
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
  return new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).blob()
}

async function open() {
  const bundle = await fsBundle()
  try { const c = new PGlite('idb://ai-emhana-demo-v1', { fsBundle: bundle }); await c.waitReady; return c }
  catch { const c = new PGlite({ fsBundle: bundle }); await c.waitReady; return c }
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
