/**
 * Client for the Python AI service (ai-service/, scikit-learn).
 *
 * The Python model is OPTIONAL: when it runs, triage uses an ensemble
 * (Naive Bayes in Node.js + Logistic Regression in Python); when it is down or slow,
 * the backend silently uses its own model. Safety rules (103) never depend on it.
 *
 * triage() is synchronous, so callers first `await warm(texts)` and triage() then reads the cache.
 */
import { config } from "../config.js";

type Probs = Record<string, number>;
const cache = new Map<string, Probs>();
const state = { up: false, checkedAt: 0, model: null as string | null, metrics: null as Record<string, number> | null };

const key = (t: string) => t.trim().toLowerCase();

async function check() {
  if (!config.aiServiceUrl) { state.up = false; return; }
  if (Date.now() - state.checkedAt < (state.up ? 60_000 : 15_000)) return;
  state.checkedAt = Date.now();
  try {
    const r = await fetch(`${config.aiServiceUrl}/health`, { signal: AbortSignal.timeout(800) });
    const j = (await r.json()) as { ok?: boolean; model?: string; metrics?: Record<string, number> };
    state.up = r.ok && Boolean(j.ok); state.model = j.model ?? null; state.metrics = j.metrics ?? null;
  } catch { state.up = false; }
}

/** Ask the Python model for these texts (batched, 1.5 s timeout). Never throws. */
export async function warm(texts: string[]) {
  await check();
  if (!state.up) return;
  const todo = [...new Set(texts.map(key).filter((t) => t && !cache.has(t)))].slice(0, 20);
  if (!todo.length) return;
  try {
    const r = await fetch(`${config.aiServiceUrl}/predict`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texts: todo }), signal: AbortSignal.timeout(1500),
    });
    if (!r.ok) return;
    const j = (await r.json()) as { probs: Probs[] };
    todo.forEach((t, i) => { if (j.probs?.[i]) cache.set(t, j.probs[i]); });
    while (cache.size > 500) cache.delete(cache.keys().next().value!);
  } catch { state.up = false; state.checkedAt = Date.now(); }
}

export const pythonProbs = (text: string): Probs | undefined => cache.get(key(text));
export const pythonStatus = () => ({ up: state.up, model: state.model, metrics: state.metrics, url: config.aiServiceUrl || null });
/** For tests. */
export function resetMlClient() { cache.clear(); state.up = false; state.checkedAt = 0; state.model = null; state.metrics = null; }
