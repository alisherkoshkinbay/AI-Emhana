/**
 * Loads the in-page backend in the background and answers API calls as soon as it is ready,
 * so the interface appears at once instead of waiting for the database to start.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Api = (m: string, u: string, b: unknown, t: string | null) => Promise<{ status: number; data: unknown }>
const w = window as any
// Start after the page's own load event, so the interface is shown first and the large database files load after it
const loading: Promise<Api> = new Promise<void>((go) => {
  if (document.readyState === 'complete') return go()
  addEventListener('load', () => go(), { once: true })
  setTimeout(go, 2500) // a slow image or font must not hold the database back
}).then(() => import('./runtime')).then(async () => { await w.__emhanaReady; return w.__emhanaRealApi as Api })
w.__emhanaApi = ((m, u, b, t) => loading.then((api) => api(m, u, b, t))) as Api
w.__emhanaLoading = loading
