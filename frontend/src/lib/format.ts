import type { ApptStatus, Urgency } from './api'

const MONTHS = ['қаң', 'ақп', 'нау', 'сәу', 'мам', 'мау', 'шіл', 'там', 'қыр', 'қаз', 'қар', 'жел']
const MONTHS_FULL = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан']
const DAYS = ['Жексенбі', 'Дүйсенбі', 'Сейсенбі', 'Сәрсенбі', 'Бейсенбі', 'Жұма', 'Сенбі']
export const DAYS_SHORT = ['Жс', 'Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сб']

export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const parse = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00` : iso)
export const fmtTime = (iso: string) => iso.slice(11, 16)
export const fmtDate = (iso: string) => { const d = parse(iso); return `${d.getDate()} ${MONTHS_FULL[d.getMonth()]}` }
export const fmtDateShort = (iso: string) => { const d = parse(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]}` }
export const fmtDayName = (iso: string) => DAYS[parse(iso).getDay()]
export function fmtWhen(iso: string) {
  const d = iso.slice(0, 10), today = isoDay(new Date()), tomorrow = isoDay(new Date(Date.now() + 864e5))
  const day = d === today ? 'Бүгін' : d === tomorrow ? 'Ертең' : `${fmtDate(iso)}, ${fmtDayName(iso).toLowerCase()}`
  return `${day}, ${fmtTime(iso)}`
}
export const ageFrom = (birth: string | null) => {
  if (!birth) return null
  const b = parse(birth), n = new Date()
  return n.getFullYear() - b.getFullYear() - (n < new Date(n.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0)
}

export const STATUS: Record<ApptStatus, { label: string; cls: string }> = {
  BOOKED: { label: 'Жазылған', cls: 'bg-brand-50 text-brand-700 ring-brand-200' },
  CONFIRMED: { label: 'Расталған', cls: 'bg-indigo-50 text-indigo-700 ring-indigo-200' },
  COMPLETED: { label: 'Аяқталды', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  CANCELLED: { label: 'Болдырылмады', cls: 'bg-slate-100 text-slate-500 ring-slate-200' },
  NO_SHOW: { label: 'Келмеді', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
}
export const URGENCY: Record<Urgency, { label: string; cls: string; dot: string }> = {
  RED: { label: 'Шұғыл', cls: 'bg-rose-600 text-white ring-rose-600', dot: 'bg-rose-600' },
  ORANGE: { label: 'Бүгін', cls: 'bg-orange-500 text-white ring-orange-500', dot: 'bg-orange-500' },
  YELLOW: { label: '1–2 күн', cls: 'bg-amber-100 text-amber-800 ring-amber-200', dot: 'bg-amber-400' },
  GREEN: { label: 'Жоспарлы', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500' },
}
export const LAB_STATUS = {
  NORMAL: { label: 'Қалыпты', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  LOW: { label: 'Төмен', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
  HIGH: { label: 'Жоғары', cls: 'bg-rose-50 text-rose-700 ring-rose-200' },
}
export const BLOOD_TYPES = ['O(I)+', 'O(I)-', 'A(II)+', 'A(II)-', 'B(III)+', 'B(III)-', 'AB(IV)+', 'AB(IV)-']
/** Current local time as "YYYY-MM-DDTHH:MM" (same format as the API returns). */
export const nowLocal = () => { const d = new Date(); return `${isoDay(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
