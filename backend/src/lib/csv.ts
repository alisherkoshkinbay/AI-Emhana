/**
 * Minimal CSV parser for bulk imports.
 * Handles: comma OR semicolon delimiter (Excel in KZ/RU locale saves with ";"), quoted fields,
 * "" escapes, CRLF, UTF-8 BOM, empty lines. Header names are normalised to lower_snake_case.
 */
export interface CsvRow { line: number; data: Record<string, string> }

export function parseCsv(text: string): { headers: string[]; rows: CsvRow[] } {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const delim = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const records: { line: number; cells: string[] }[] = [];
  let cell = "", cells: string[] = [], quoted = false, line = 1, startLine = 1;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else { if (ch === "\n") line++; cell += ch; }
    } else if (ch === '"') quoted = true;
    else if (ch === delim) { cells.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      cells.push(cell); records.push({ line: startLine, cells }); cells = []; cell = ""; line++; startLine = line;
    } else cell += ch;
  }
  if (cell !== "" || cells.length) { cells.push(cell); records.push({ line: startLine, cells }); }
  const nonEmpty = records.filter((r) => r.cells.some((c) => c.trim() !== ""));
  if (!nonEmpty.length) return { headers: [], rows: [] };
  const headers = nonEmpty[0].cells.map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  const rows = nonEmpty.slice(1).map((r) => ({
    line: r.line,
    data: Object.fromEntries(headers.map((h, i) => [h, (r.cells[i] ?? "").trim()])),
  }));
  return { headers, rows };
}

/** "112,5" (Excel, comma decimal) and "112.5" are both accepted. */
export const parseNumber = (s: string) => {
  const n = Number(s.replace(/\s/g, "").replace(",", "."));
  return s.trim() !== "" && Number.isFinite(n) ? n : null;
};

/** Dates as Excel writes them: "2026-12-01", "2026-12-01 09:30", "01.12.2026", "01.12.2026 09:30". */
export function parseCsvDate(s: string): Date | null {
  const t = s.trim();
  const dmY = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(t);
  if (dmY) return new Date(+dmY[3], +dmY[2] - 1, +dmY[1], +(dmY[4] ?? 0), +(dmY[5] ?? 0));
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/.exec(t);
  if (iso) return new Date(+iso[1], +iso[2] - 1, +iso[3], +(iso[4] ?? 0), +(iso[5] ?? 0));
  return null;
}
