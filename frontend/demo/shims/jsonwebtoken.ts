/** Browser demo only: a minimal token (base64 JSON + expiry). The real server uses signed JWT (jsonwebtoken). */
/* eslint-disable @typescript-eslint/no-explicit-any */
const b64 = (s: string) => btoa(unescape(encodeURIComponent(s)))
const unb64 = (s: string) => decodeURIComponent(escape(atob(s)))
function seconds(v: string | number | undefined) {
  if (typeof v === 'number') return v
  const m = /^(\d+)\s*([smhd])?$/.exec(v ?? '12h'); if (!m) return 43200
  return Number(m[1]) * ({ s: 1, m: 60, h: 3600, d: 86400 } as any)[m[2] ?? 's']
}
export function sign(payload: object, _secret: string, opts: { expiresIn?: string | number } = {}) {
  return 'demo.' + b64(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + seconds(opts.expiresIn) }))
}
export function verify(token: string) {
  if (!token.startsWith('demo.')) throw new Error('invalid token')
  const p = JSON.parse(unb64(token.slice(5)))
  if (p.exp * 1000 < Date.now()) throw new Error('expired')
  return p
}
export type SignOptions = any
export default { sign, verify }
