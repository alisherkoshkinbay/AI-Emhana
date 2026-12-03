/**
 * AI triage: free text (Kazakh / Russian / mixed) -> specialty, urgency, red flags.
 *
 *  1. Safety rules  — deterministic red-flag patterns decide EMERGENCY. Never the model or an LLM.
 *  2. Classifier    — Multinomial Naive Bayes on character 3–5-grams + words, trained at startup
 *                     on ~2 400 generated complaints (204 symptom phrases × templates).
 *  3. Lexicon       — medical keyword stems; final score = 0.55·model + 0.45·lexicon.
 *  4. Low confidence (< 0.35) -> therapist (GP), exactly like a real polyclinic.
 *  5. Urgency rules + age modifier (≥65 or ≤3 years -> one level up, never to RED automatically).
 *  6. Optional Python service (scikit-learn LogReg): if it answered, model part = mean(NB, LogReg).
 */
import data from "./triage-data.json" with { type: "json" };
import { SPECIALTIES, type SpecialtyCode } from "../lib/catalog.js";
import { pythonProbs } from "./ml-client.js";

export type Urgency = "RED" | "ORANGE" | "YELLOW" | "GREEN";
type Rule = [pattern: string, reason: string];

const compile = (rules: Rule[]) => rules.map(([p, r]) => [new RegExp(p, "iu"), r] as const);
const RED = compile(data.red as Rule[]);
const ORANGE = compile(data.orange as Rule[]);
const YELLOW = compile(data.yellow as Rule[]);
const LEXICON = Object.fromEntries(
  Object.entries(data.lexicon as Record<string, string[]>).map(([k, ps]) => [k, ps.map((p) => new RegExp(p, "iu"))]),
) as Record<SpecialtyCode, RegExp[]>;

export const CONFIDENCE_THRESHOLD = 0.35;
const MODEL_WEIGHT = 0.55;

// ------------------------------------------------------------------ dataset
export function buildDataset(seed = 42) {
  let s = seed;
  const rand = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  const texts: string[] = [], labels: SpecialtyCode[] = [], groups: string[] = [];
  const symptoms = data.symptoms as Record<SpecialtyCode, { kk: string[]; ru: string[] }>;
  const templates = data.templates as { kk: string[]; ru: string[] };
  const generic = [...symptoms.therapy.kk.slice(0, 4), ...symptoms.therapy.ru.slice(0, 4)];
  for (const code of Object.keys(symptoms) as SpecialtyCode[]) {
    for (const lang of ["kk", "ru"] as const) {
      for (const sym of symptoms[code][lang]) {
        for (const tpl of templates[lang]) {
          texts.push(tpl.replace("{s}", sym).replace("{d}", String(2 + Math.floor(rand() * 6))));
          labels.push(code); groups.push(sym);
        }
        if (code !== "therapy") {
          texts.push(`${sym}, ${pick(generic)}`); labels.push(code); groups.push(sym);
          texts.push(`${sym} және ${pick(symptoms[code][lang === "kk" ? "ru" : "kk"])}`); labels.push(code); groups.push(sym);
        }
      }
    }
  }
  return { texts, labels, groups };
}

// ------------------------------------------------------------------ Naive Bayes
export function features(text: string): string[] {
  const t = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim()} `;
  const f: string[] = [];
  for (const w of t.trim().split(" ")) if (w) f.push(`w:${w}`);
  for (const w of t.trim().split(" ")) {
    const p = ` ${w} `;
    for (let n = 3; n <= 5; n++) for (let i = 0; i + n <= p.length; i++) f.push(p.slice(i, i + n));
  }
  return f;
}

export class NaiveBayes {
  private logPrior = new Map<string, number>();
  private counts = new Map<string, Map<string, number>>();
  private totals = new Map<string, number>();
  private vocab = new Set<string>();
  classes: string[] = [];

  fit(texts: string[], labels: string[], alpha = 0.5) {
    this.alpha = alpha;
    this.classes = [...new Set(labels)];
    for (const c of this.classes) { this.counts.set(c, new Map()); this.totals.set(c, 0); }
    labels.forEach((c, i) => {
      const m = this.counts.get(c)!;
      for (const f of features(texts[i])) {
        m.set(f, (m.get(f) ?? 0) + 1);
        this.totals.set(c, this.totals.get(c)! + 1);
        this.vocab.add(f);
      }
    });
    for (const c of this.classes) this.logPrior.set(c, Math.log(labels.filter((l) => l === c).length / labels.length));
    return this;
  }
  private alpha = 0.5;

  /** Share of the text's features the model has ever seen (0..1). Gibberish -> low. */
  coverage(text: string) {
    const all = features(text);
    return all.length ? all.filter((f) => this.vocab.has(f)).length / all.length : 0;
  }

  /** Class probabilities (softmax of log-likelihoods). */
  predictProba(text: string): Record<string, number> {
    const fs = features(text).filter((f) => this.vocab.has(f));
    const V = this.vocab.size;
    const scores = this.classes.map((c) => {
      const m = this.counts.get(c)!, total = this.totals.get(c)!;
      let s = this.logPrior.get(c)!;
      for (const f of fs) s += Math.log(((m.get(f) ?? 0) + this.alpha) / (total + this.alpha * V));
      return s;
    });
    // temperature keeps probabilities informative instead of 0/1 (NB is over-confident)
    const T = Math.max(1, fs.length / 6);
    const max = Math.max(...scores);
    const exps = scores.map((s) => Math.exp((s - max) / T));
    const sum = exps.reduce((a, b) => a + b, 0);
    return Object.fromEntries(this.classes.map((c, i) => [c, exps[i] / sum]));
  }
}

let model: NaiveBayes | null = null;
export function getModel() {
  if (!model) {
    const { texts, labels } = buildDataset();
    model = new NaiveBayes().fit(texts, labels);
  }
  return model;
}

// ------------------------------------------------------------------ scoring
export function lexiconScores(text: string): Record<SpecialtyCode, number> {
  const hits = Object.fromEntries(
    Object.entries(LEXICON).map(([c, ps]) => [c, ps.filter((p) => p.test(text)).length]),
  ) as Record<SpecialtyCode, number>;
  const total = Object.values(hits).reduce((a, b) => a + b, 0);
  return Object.fromEntries(Object.entries(hits).map(([c, h]) => [c, total ? h / total : 0])) as Record<SpecialtyCode, number>;
}

export function classify(text: string): [SpecialtyCode, number][] {
  const lower = text.toLowerCase();
  const nb = getModel().predictProba(lower);
  const py = pythonProbs(text);
  const ml = py ? Object.fromEntries(Object.keys(nb).map((c) => [c, ((nb[c] ?? 0) + (py[c] ?? 0)) / 2])) : nb;
  const lex = lexiconScores(lower);
  const anyLex = Object.values(lex).some((v) => v > 0);
  const w = anyLex ? MODEL_WEIGHT : 1;
  // With no medical keyword at all, trust the model only as much as it "knows" the words.
  const trust = anyLex ? 1 : Math.min(1, getModel().coverage(lower) * 1.25);
  return (Object.keys(SPECIALTIES) as SpecialtyCode[])
    .map((c) => [c, trust * (w * (ml[c] ?? 0) + (1 - w) * (lex[c] ?? 0))] as [SpecialtyCode, number])
    .sort((a, b) => b[1] - a[1]);
}

/** Negated symptoms ("қызу жоқ", "температуры нет", "без температуры") must not count as symptoms. */
const NEGATED = /(қызу[\p{L}]*|температура[\p{L}]*|ісік|құсу|ентігу)\s+(жоқ|болған жоқ|нет)|без\s+температур[\p{L}]*|температуры\s+нет|температура\s+в\s+норме/giu;
export const stripNegations = (text: string) => text.toLowerCase().replace(NEGATED, " ");

export function assessUrgency(text: string, age?: number | null) {
  const t = stripNegations(text);
  const red = RED.filter(([p]) => p.test(t)).map(([, r]) => r);
  if (red.length) return { urgency: "RED" as Urgency, redFlags: red, reasons: red };
  const orange = ORANGE.filter(([p]) => p.test(t)).map(([, r]) => r);
  const yellow = YELLOW.filter(([p]) => p.test(t)).map(([, r]) => r);
  let urgency: Urgency = orange.length ? "ORANGE" : yellow.length ? "YELLOW" : "GREEN";
  let reasons = orange.length ? orange : yellow;
  if (age != null && (age >= 65 || age <= 3) && (urgency === "YELLOW" || urgency === "GREEN")) {
    urgency = urgency === "YELLOW" ? "ORANGE" : "YELLOW";
    reasons = [...reasons, `Жас ерекшелігі (${age} жас) — басымдық жоғарылатылды`];
  }
  return { urgency, redFlags: [] as string[], reasons };
}

export interface TriageResult {
  specialty: SpecialtyCode;
  specialtyName: string;
  confidence: number;
  lowConfidence: boolean;
  urgency: Urgency;
  redFlags: string[];
  reasons: string[];
  top3: { code: SpecialtyCode; name: string; score: number }[];
  models: string[];
}

export function triage(text: string, age?: number | null): TriageResult {
  const ranked = classify(text);
  let [best, score] = ranked[0];
  const lowConfidence = score < CONFIDENCE_THRESHOLD;
  if (lowConfidence) best = "therapy";
  const u = assessUrgency(text, age);
  return {
    specialty: best,
    specialtyName: SPECIALTIES[best].name,
    confidence: Math.round(score * 1000) / 1000,
    lowConfidence,
    ...u,
    top3: ranked.slice(0, 3).map(([c, s]) => ({ code: c, name: SPECIALTIES[c].name, score: Math.round(s * 1000) / 1000 })),
    models: pythonProbs(text) ? ["Naive Bayes (Node.js)", "LogReg (Python)"] : ["Naive Bayes (Node.js)"],
  };
}
