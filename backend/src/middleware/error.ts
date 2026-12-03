/** Central error handling: one JSON shape for every error, no stack traces leaked to clients. */
import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { HttpError, isUniqueViolation } from "../lib/errors.js";
import { fieldName } from "../lib/zod-kk.js";

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: "Мұндай API жолы жоқ" });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return res.status(400).json({
      error: first ? `${fieldName(first.path)}: ${first.message}` : "Деректер қате",
      details: err.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
    });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }
  if (isUniqueViolation(err)) {
    return res.status(409).json({ error: "Мұндай жазба бар (қайталануға болмайды)" });
  }
  if (err instanceof SyntaxError && "body" in (err as object)) {
    return res.status(400).json({ error: "JSON форматы қате" });
  }
  console.error("[unhandled]", err);
  res.status(500).json({ error: "Серверде күтпеген қате. Кейінірек қайталаңыз." });
}
