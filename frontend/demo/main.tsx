// Browser demo entry: the interface renders at once; the in-page backend (database, AI, API routes) loads beside it.
import './bridge'
import '../src/main'

// First visit: the database is created and filled in the browser (~10 s). Say so instead of a silent wait.
const overlay = document.createElement('div')
overlay.setAttribute('role', 'status')
overlay.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9999;width:max-content;max-width:calc(100vw - 32px);text-align:center;background:#121a31;color:#eef2ff;border:1px solid rgba(143,178,255,.3);border-radius:14px;padding:12px 18px;font:600 14px Inter,system-ui,sans-serif;box-shadow:0 6px 0 #050913,0 20px 40px -10px rgba(0,0,0,.9)'
overlay.textContent = 'Демо дерекқор браузерде дайындалып жатыр… (бірінші рет 10–30 секунд)'
const timer = setTimeout(() => document.body.appendChild(overlay), 400)
;(window as unknown as { __emhanaLoading: Promise<unknown> }).__emhanaLoading.then(
  () => { clearTimeout(timer); overlay.remove() },
  (e: unknown) => {
    // Say plainly that the demo could not start here, instead of waiting forever
    clearTimeout(timer)
    overlay.textContent = `Демо дерекқор бұл браузерде іске қосылмады (${e instanceof Error ? e.message : String(e)}). Chrome немесе Safari-дің жаңа нұсқасында ашып көріңіз.`
    overlay.style.background = '#3b0d1c'
    overlay.style.borderColor = 'rgba(255,120,150,.45)'
    if (!overlay.isConnected) document.body.appendChild(overlay)
  },
)
