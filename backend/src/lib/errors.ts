/** Typed HTTP errors. Throw them anywhere; the error middleware turns them into JSON. */
export class HttpError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}
export const badRequest = (m: string, d?: unknown) => new HttpError(400, m, d);
export const unauthorized = (m = "Жүйеге кіру қажет") => new HttpError(401, m);
export const forbidden = (m = "Бұл әрекетке рұқсатыңыз жоқ") => new HttpError(403, m);
export const notFound = (m = "Табылмады") => new HttpError(404, m);
export const conflict = (m: string) => new HttpError(409, m);

/** PostgreSQL unique-violation code (same in PGlite and the real server). */
export const isUniqueViolation = (e: unknown) => {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code === "23505" || err?.cause?.code === "23505";
};
