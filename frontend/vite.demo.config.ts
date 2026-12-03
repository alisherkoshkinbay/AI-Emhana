/**
 * Browser-only demo build: the backend's real routes, validation, AI triage and seed data run inside the page
 * on PGlite (PostgreSQL in WASM). Output: dist-demo/ — a static site that needs no server.
 *   npx vite build --config vite.demo.config.ts
 */
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

const here = (p: string) => path.resolve(__dirname, p)
const back = (p: string) => path.resolve(__dirname, '../backend/node_modules', p)

export default defineConfig({
  root: here('demo'),
  base: './',
  publicDir: here('public'),
  plugins: [
    react(), tailwindcss(),
    // PGlite's own pglite.data is not emitted: the artifact host refuses .data files, and the demo hands PGlite
    // the same bundle from demo/pglite-data.ts (see db-client.ts)
    { name: 'drop-pglite-data', generateBundle(_, bundle) { for (const k of Object.keys(bundle)) if (k.endsWith('.data')) delete bundle[k] } },
  ],
  define: {
    'import.meta.env.VITE_DEMO': JSON.stringify('1'),
    'process.env': JSON.stringify({ NODE_ENV: 'demo', AI_SERVICE_URL: '', JWT_SECRET: 'browser-demo' }),
    'process.argv': '[]',
  },
  resolve: {
    alias: [
      { find: /^(\.\.?\/)+db\/client\.js$/, replacement: here('demo/db-client.ts') },
      { find: /^\.\/client\.js$/, replacement: here('demo/db-client.ts') },
      { find: /^express$/, replacement: here('demo/shims/express.ts') },
      { find: /^jsonwebtoken$/, replacement: here('demo/shims/jsonwebtoken.ts') },
      { find: /^(dotenv\/config|node:url|node:path|node:fs|pg)$/, replacement: here('demo/shims/empty.ts') },
      { find: /^drizzle-orm(\/.*)?$/, replacement: back('drizzle-orm') + '$1' },
      { find: /^@electric-sql\/pglite$/, replacement: back('@electric-sql/pglite') },
    ],
  },
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  build: { outDir: here('dist-demo'), emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 4000 },
})
