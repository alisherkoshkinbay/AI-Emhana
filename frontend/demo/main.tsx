// Browser demo entry: the interface renders at once; the in-page backend (database, AI, API routes) loads beside it.
import './bridge'
import '../src/main'

// First visit: the database is created and filled in the browser (~10 s). Say so instead of a silent wait.
const overlay = document.createElement('div')
overlay.setAttribute('role', 'status')
overlay.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9999;background:#121a31;color:#eef2ff;border:1px solid rgba(143,178,255,.3);border-radius:14px;padding:12px 18px;font:600 14px Inter,system-ui,sans-serif;box-shadow:0 6px 0 #050913,0 20px 40px -10px rgba(0,0,0,.9)'
overlay.textContent = 'Демо дерекқор браузерде дайындалып жатыр…'
const timer = setTimeout(() => document.body.appendChild(overlay), 400)
;(window as unknown as { __emhanaLoading: Promise<unknown> }).__emhanaLoading.finally(() => { clearTimeout(timer); overlay.remove() })
