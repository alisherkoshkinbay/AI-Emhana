/**
 * Real LLM layer (Google Gemini, REST API — no SDK needed).
 *
 * Turned on by GEMINI_API_KEY in backend/.env. Without a key everything works in demo mode.
 * The model name comes from GEMINI_MODEL; if Google has retired that name (404), we ask the
 * API for the list of models and pick an available "flash" model automatically.
 *
 * Privacy: we never send the patient's name, e-mail, phone or address — only age, the
 * conversation text and lab values the patient asked about.
 */
import { config } from "../config.js";

const BASE = "https://generativelanguage.googleapis.com/v1beta";

export interface LlmTurn { role: "user" | "model"; text: string }
export interface LlmStatus { mode: "gemini" | "demo"; model: string | null; lastError: string | null; lastOkAt: string | null }

const state: { model: string | null; lastError: string | null; lastOkAt: Date | null } = { model: null, lastError: null, lastOkAt: null };

export function llmEnabled() { return Boolean(config.geminiApiKey); }

export function llmStatus(): LlmStatus {
  return {
    mode: llmEnabled() ? "gemini" : "demo",
    model: llmEnabled() ? (state.model ?? config.geminiModel) : null,
    lastError: state.lastError,
    lastOkAt: state.lastOkAt?.toISOString() ?? null,
  };
}

/** For tests. */
export function resetLlmState() { state.model = null; state.lastError = null; state.lastOkAt = null; }

class LlmError extends Error { constructor(msg: string, public status = 0) { super(msg); } }

const noThinkingConfig = new Set<string>();   // models that rejected thinkingConfig (older generations)

/**
 * Newer Gemini models "think" before answering, and thinking tokens count against maxOutputTokens:
 * with a small limit the visible answer comes back EMPTY. So: ask for low thinking, keep a generous
 * limit, skip thought parts, and retry without thinkingConfig if a model does not support it.
 */
async function call(model: string, system: string, turns: LlmTurn[], maxTokens: number): Promise<string> {
  const think = !noThinkingConfig.has(model);
  const res = await fetch(`${BASE}/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": config.geminiApiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
      generationConfig: { temperature: 0.4, maxOutputTokens: Math.max(maxTokens, 4096), ...(think ? { thinkingConfig: { thinkingLevel: "low" } } : {}) },
    }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { msg += `: ${((await res.json()) as { error?: { message?: string } }).error?.message ?? ""}`; } catch { /* ignore */ }
    if (think && res.status === 400 && /thinking/i.test(msg)) { noThinkingConfig.add(model); return call(model, system, turns, maxTokens); }
    throw new LlmError(msg.slice(0, 300), res.status);
  }
  const j = (await res.json()) as { candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[]; promptFeedback?: { blockReason?: string } };
  const c = j.candidates?.[0];
  const text = c?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? "").join("").trim();
  if (!text) throw new LlmError(`бос жауап (${j.promptFeedback?.blockReason ?? c?.finishReason ?? "себебі белгісіз"})`);
  return text;
}

/** Ask Google which "flash" models this key can use, best first: stable, then lite, then preview. */
export async function discoverModels(): Promise<string[]> {
  const res = await fetch(`${BASE}/models?pageSize=200`, { headers: { "x-goog-api-key": config.geminiApiKey }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) return [];
  const j = (await res.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
  const names = (j.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m) => m.name.replace(/^models\//, ""))
    .filter((n) => /gemini/.test(n) && /flash/.test(n) && !/(image|tts|audio|live|embed|vision|thinking-exp)/.test(n));
  const score = (n: string) => (/preview|exp/.test(n) ? 100 : 0) + (/lite/.test(n) ? 10 : 0) - (parseFloat(n.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? "0"));
  return [...new Set(names)].sort((a, b) => score(a) - score(b));
}
export async function discoverModel(): Promise<string | null> { return (await discoverModels())[0] ?? null; }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** 429 / 5xx / timeout: Google is busy — worth retrying or trying another model. */
const isBusy = (e: unknown) => e instanceof LlmError ? [429, 500, 502, 503, 504].includes(e.status) : (e as Error)?.name === "TimeoutError" || (e as Error)?.name === "AbortError";
const isUnknownModel = (e: unknown) => e instanceof LlmError && (e.status === 404 || (e.status === 400 && /model/i.test(e.message)));

/**
 * Generate text. Returns null on any failure — callers then fall back to demo mode.
 * "Model is overloaded" (503) / rate limit (429): retry once, then try other available flash models.
 * Retired model name (404): switch to an available model. Bad key (400/401/403): stop at once.
 */
export async function generate(system: string, turns: LlmTurn[], maxTokens = 700): Promise<string | null> {
  if (!llmEnabled()) return null;
  const first = state.model ?? config.geminiModel;
  const tried = new Set<string>();
  const deadline = Date.now() + 40_000;
  let lastErr: unknown = null;
  let others: string[] | null = null;
  let model: string | undefined = first;
  for (let attempt = 0; model && attempt < 5 && Date.now() < deadline; attempt++) {
    try {
      const text = await call(model, system, turns, maxTokens);
      state.model = model; state.lastError = null; state.lastOkAt = new Date();
      if (model !== first) console.warn(`[gemini] ${first} қолжетімсіз болды, ${model} моделіне ауыстым`);
      return text;
    } catch (e) {
      lastErr = e;
      if (!isBusy(e) && !isUnknownModel(e)) break;                       // e.g. invalid key: no point retrying
      if (isBusy(e) && !tried.has(model)) { tried.add(model); await sleep(900); continue; }   // one retry of the same model
      tried.add(model);
      if (!others) others = await discoverModels().catch(() => []);
      model = others.find((m) => !tried.has(m));
    }
  }
  state.lastError = String((lastErr as Error)?.message ?? "белгісіз қате");
  console.warn(`[gemini] ${state.lastError}`);   // visible in the terminal; the key is never printed
  return null;
}
