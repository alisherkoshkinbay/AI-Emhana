/** Single source of "now" for the whole app; tests freeze it for deterministic results. */
let frozen: Date | null = null;
export const now = () => (frozen ? new Date(frozen) : new Date());
export const freezeTime = (d: Date | null) => { frozen = d; };

export const addMinutes = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
export const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
/** "2026-12-03" in local time */
export const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Parse "2026-12-03T09:20" (local, no timezone) -> Date */
export const parseLocal = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(s);
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0));
};
/** Local ISO without timezone, as the frontend expects: "2026-12-03T09:20:00" */
export const localIso = (d: Date) =>
  `${isoDay(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:00`;
