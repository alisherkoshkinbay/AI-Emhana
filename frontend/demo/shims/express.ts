/**
 * Browser stand-in for the parts of Express the backend routers use: Router(), use/get/post/put/patch/delete,
 * req.params/query/body/headers/user, res.status().json(). Lets the REAL backend route code run in the browser demo.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Next = (err?: unknown) => void
type Handler = ((req: any, res: any, next: Next) => unknown) | RouterImpl
interface Layer { method: string | null; path: string | null; handlers: Handler[] }

export class RouterImpl {
  stack: Layer[] = []
  use(...args: any[]) { const path = typeof args[0] === 'string' ? args.shift() : null; this.stack.push({ method: null, path, handlers: args.flat() }); return this }
  private add(method: string, path: string, handlers: Handler[]) { this.stack.push({ method, path, handlers }); return this }
  get(p: string, ...h: Handler[]) { return this.add('GET', p, h) }
  post(p: string, ...h: Handler[]) { return this.add('POST', p, h) }
  put(p: string, ...h: Handler[]) { return this.add('PUT', p, h) }
  patch(p: string, ...h: Handler[]) { return this.add('PATCH', p, h) }
  delete(p: string, ...h: Handler[]) { return this.add('DELETE', p, h) }
}
export function Router() { return new RouterImpl() }

function match(pattern: string, path: string): Record<string, string> | null {
  const a = pattern.split('/').filter(Boolean), b = path.split('/').filter(Boolean)
  if (a.length !== b.length) return null
  const params: Record<string, string> = {}
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) params[a[i].slice(1)] = decodeURIComponent(b[i])
    else if (a[i] !== b[i]) return null
  }
  return params
}

function call(h: (req: any, res: any, next: Next) => unknown, req: any, res: any): Promise<{ next: boolean; err?: unknown }> {
  return new Promise((resolve) => {
    let done = false
    const next: Next = (err) => { if (!done) { done = true; resolve({ next: true, err }) } }
    Promise.resolve().then(() => h(req, res, next)).then(
      () => { if (!done && res.ended) { done = true; resolve({ next: false }) } else if (!done) { /* waiting for next() */ setTimeout(() => { if (!done) { done = true; resolve({ next: false }) } }, 0) } },
      (e) => { if (!done) { done = true; resolve({ next: true, err: e }) } },
    )
  })
}

/** Runs a router's stack. Returns an error if one was raised, or 'unhandled' if nothing answered. */
export async function run(router: RouterImpl, req: any, res: any, path: string): Promise<unknown | 'unhandled'> {
  for (const layer of router.stack) {
    if (layer.method && layer.method !== req.method) continue
    if (layer.method) {
      const params = match(layer.path!, path)
      if (!params) continue
      req.params = params
    } else if (layer.path && !(path === layer.path || path.startsWith(layer.path + '/'))) continue
    for (const h of layer.handlers) {
      if (h instanceof RouterImpl) {
        const r = await run(h, req, res, layer.path ? path.slice(layer.path.length) || '/' : path)
        if (r !== 'unhandled') return r
        continue
      }
      const out = await call(h, req, res)
      if (out.err) return out.err
      if (res.ended) return undefined
      if (!out.next) return undefined
    }
  }
  return 'unhandled'
}

const express = Object.assign(() => { throw new Error('not available in the browser demo') }, { Router, json: () => (_r: any, _s: any, n: Next) => n() })
export default express
export type Request = any
export type Response = any
export type NextFunction = Next
