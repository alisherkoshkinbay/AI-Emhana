// Typed API client: one place for base URL, JWT header and error handling.

export type Role = 'PATIENT' | 'DOCTOR' | 'ADMIN' | 'LAB'
export type Urgency = 'RED' | 'ORANGE' | 'YELLOW' | 'GREEN'
export type ApptStatus = 'BOOKED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW'

export interface Me { id: number; role: Role; fullName: string; email: string; patientId: number | null; doctorId: number | null }
export interface Specialty { code: string; name: string; about: string }
export interface Region { id: number; code: string; name: string; centerCity: string; lat: number; lon: number }
export interface DoctorCard {
  id: number; fullName: string; specialty: string; specialtyName: string; room: string; experienceYears: number; bio: string
  slotMinutes: number; nextFreeSlot: string | null
  clinic: { id: number; name: string; address: string; lat: number; lon: number; regionCode: string; regionName: string }
}
export interface Appointment {
  id: number; startAt: string; endAt: string; status: ApptStatus; reason: string; urgency: Urgency; cancelReason: string | null
  doctor: { id: number; fullName: string; specialty: string; specialtyName: string; room: string }
  clinic: { name: string; address: string }
}
export interface MedicalRecord {
  id: number; patientId: number; doctorId: number; appointmentId: number | null; complaints: string; diagnosis: string
  conclusion: string; prescription: string; createdAt: string; doctorName?: string; specialtyName?: string
}
export interface LabResult {
  id: number; testCode: string; testName: string; value: number; unit: string; refMin: number; refMax: number
  status: 'NORMAL' | 'LOW' | 'HIGH'; note: string; takenAt: string
}
export interface Notification { id: number; type: string; title: string; body: string; link: string | null; isRead: boolean; createdAt: string }
export interface ChatMeta { kind: string; urgency?: Urgency; specialty?: string; specialtyName?: string; actions?: { label: string; to: string }[] }
export interface ChatMessage { id?: number; role: 'user' | 'assistant'; content: string; meta?: ChatMeta | null; createdAt?: string }
export interface PatientProfile {
  fullName: string; email: string; phone: string | null; birthDate: string | null; age: number | null; gender: string | null
  bloodType: string | null; allergies: string; chronicConditions: string; address: string; regionCode: string | null; regionName: string | null
}
export interface TriageOption { doctorId: number; doctorName: string; clinicName: string; clinicAddress: string; lat: number; lon: number; distanceKm: number; nextFree: string | null }
export interface TriageResult {
  specialty: string; specialtyName: string; confidence: number; lowConfidence: boolean; urgency: Urgency; redFlags: string[]; reasons: string[]
  top3: { code: string; name: string; score: number }[]
  models?: string[]
  route: 'call_103' | 'trauma' | 'today' | 'book'
  location: { lat: number; lon: number; regionName: string | null; source: string }
  options: TriageOption[]; nearestId: number | null; earliestId: number | null; daysSaved: number | null; outOfArea: boolean
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

const TOKEN = 'emhana.token'
export const tokenStore = {
  get: () => { try { return localStorage.getItem(TOKEN) } catch { return null } },
  set: (t: string | null) => { try { if (t) localStorage.setItem(TOKEN, t); else localStorage.removeItem(TOKEN) } catch { /* private mode */ } },
}

export async function api<T>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const token = tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`
  // Browser demo build: the backend runs inside the page (frontend/demo/runtime.ts) — no network.
  const inPage = (window as unknown as { __emhanaApi?: (m: string, u: string, b: unknown, t: string | null) => Promise<{ status: number; data: unknown }> }).__emhanaApi
  let res: { ok: boolean; status: number }
  let data: { error?: string } | null
  try {
    if (inPage) {
      const r = await inPage(opts.method ?? 'GET', `/api${path}`, opts.body, token)
      res = { ok: r.status < 400, status: r.status }; data = r.data as typeof data
    } else {
      const f = await fetch(`/api${path}`, { method: opts.method ?? 'GET', headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) })
      res = f; data = await f.json().catch(() => null)
    }
  } catch {
    throw new ApiError(0, 'Серверге қосылу мүмкін болмады. Сервер іске қосылғанын тексеріңіз.')
  }
  if (!res.ok) {
    if (res.status === 401 && token) { tokenStore.set(null); window.dispatchEvent(new Event('emhana:logout')) }
    throw new ApiError(res.status, data?.error ?? `Қате ${res.status}`)
  }
  return data as T
}

export const get = <T,>(p: string) => api<T>(p)
export const post = <T,>(p: string, body?: unknown) => api<T>(p, { method: 'POST', body: body ?? {} })
export const put = <T,>(p: string, body: unknown) => api<T>(p, { method: 'PUT', body })
export const patch = <T,>(p: string, body: unknown) => api<T>(p, { method: 'PATCH', body })
export const del = <T,>(p: string) => api<T>(p, { method: 'DELETE' })

export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Белгісіз қате')
