/**
 * AI medical assistant (chat).
 *
 * Two modes:
 *  - DEMO (no API key): rule-based safety + our triage model + a curated knowledge base.
 *  - GEMINI (GEMINI_API_KEY in backend/.env): a real LLM writes the answer in natural language,
 *    BUT the safety layer decides first: emergencies never reach the LLM, urgency and specialist
 *    are fixed by our rules/model and passed to the LLM as constraints, and the LLM output is
 *    checked (no dosages, the specialist must be kept). Any failure -> the demo answer is used.
 *
 * Hard rules: no diagnosis, no treatment / dosages, emergencies -> 103 immediately.
 */
import { config } from "../config.js";
import { LAB_TESTS, SPECIALTIES, type SpecialtyCode } from "../lib/catalog.js";
import { assessUrgency, stripNegations, triage, type Urgency } from "./triage.js";
import { generate, type LlmTurn } from "./llm.js";
import { warm } from "./ml-client.js";

export interface ChatTurn { role: "user" | "assistant"; content: string; meta?: AssistantMeta | null }
export interface AssistantMeta {
  kind: "greeting" | "clarify" | "triage" | "emergency" | "lab" | "info" | "refuse";
  urgency?: Urgency;
  specialty?: SpecialtyCode;
  specialtyName?: string;
  confidence?: number;
  actions?: { label: string; to: string }[];
}
export interface AssistantReply { content: string; meta: AssistantMeta; source: "demo" | "gemini"; facts?: string }

const DISCLAIMER = "Бұл диагноз емес — тек жалпы ақпарат. Нақты шешімді дәрігер қабылдайды.";

const URGENCY_TEXT: Record<Urgency, string> = {
  RED: "шұғыл",
  ORANGE: "бүгін дәрігерге көріну керек",
  YELLOW: "1–2 күн ішінде дәрігерге көріну керек",
  GREEN: "жоспарлы қабылдау жеткілікті",
};

const CLARIFY: Partial<Record<SpecialtyCode, string[]>> & { default: string[] } = {
  default: ["Белгілер қашаннан бері мазалайды?", "Дене қызуыңыз бар ма? Болса — неше градус?", "Ауырсыну қаншалықты күшті, 1-ден 10-ға дейін?"],
  cardiology: ["Ауырсыну кеудеге, қолға немесе жаққа бере ме?", "Қан қысымыңызды өлшедіңіз бе? Неше болды?", "Ентігу тыныштықта да бола ма, әлде тек жүргенде ме?"],
  neurology: ["Бас ауруы кенеттен, өте қатты басталды ма?", "Көру, сөйлеу немесе қол-аяқ әлсіздігі бар ма?", "Бұрын да осындай болып па еді?"],
  gastro: ["Ауырсыну іштің қай тұсында?", "Құсу, іш өту немесе қан аралас нәжіс бар ма?", "Тамақтан кейін күшейе ме?"],
  ent: ["Дене қызуы бар ма?", "Жұтыну немесе тыныс алу қиындады ма?", "Құлақтан сұйықтық ағады ма?"],
  traumatology: ["Жарақат қашан болды?", "Аяқты/қолды қозғалта аласыз ба, ісік бар ма?", "Қатты соққы немесе биіктен құлау болды ма?"],
  dermatology: ["Бөртпе қашан пайда болды, таралып жатыр ма?", "Қышиды ма, дене қызуы бар ма?", "Жаңа дәрі немесе тағам қабылдадыңыз ба?"],
  ophthalmology: ["Көру кенеттен нашарлады ма?", "Көзге бірдеңе түсті ме немесе химиялық зат тиді ме?", "Екі көз де ме, біреуі ме?"],
};

const INFO: { re: RegExp; text: string }[] = [
  { re: /температур|қызу|ыстығым/iu, text: "Дене қызуы көтерілгенде: көп сұйықтық ішу, демалу, бөлмені желдету ұсынылады. 38,5°C-тан жоғары болса, 3 күннен ұзақ созылса, бала немесе егде адам болса, не тыныс тарылса — дәрігерге көріну керек. 40°C және одан жоғары болса немесе құрысу болса — дереу 103." },
  { re: /қысым|давлен/iu, text: "Қан қысымын тыныштықта, отырып, 5 минут демалғаннан кейін өлшеңіз. 140/90 және одан жоғары көрсеткіш қайталанса — терапевт немесе кардиологқа жазылыңыз. 180/110-нан жоғары болса және бас ауыруы, кеуде ауыруы, көз алдының бұлдырауы қосылса — 103." },
  { re: /суық ти|тұмау|орви|простуд/iu, text: "Суық тигенде көбіне демалыс, жылы сусын, бөлмедегі ылғалдылық көмектеседі. Антибиотиктер вирусқа әсер етпейді — оларды тек дәрігер тағайындайды. Тыныс тарылса, қызу 3 күннен асса немесе жағдай нашарласа — дәрігерге." },
  { re: /антибиотик|дәрі|таблетк|доз|мөлшер/iu, text: "Мен дәрі тағайындай алмаймын және мөлшерін айтпаймын — бұл тек дәрігердің құзыреті. Дәрі туралы сұрақпен терапевтке немесе фармацевтке жүгініңіз." },
];

const GREETING = /^(сәлем|салем|привет|здравств|сәлеметсіз|hello|hi)\b/iu;

function findLabTest(text: string) {
  const t = text.toLowerCase();
  for (const [code, info] of Object.entries(LAB_TESTS)) {
    const names = [info.name.toLowerCase(), code.toLowerCase(), info.name.split(" ")[0].toLowerCase()];
    if (names.some((n) => n.length >= 3 && t.includes(n))) return { code, ...info };
  }
  return null;
}

/** Collect the user's messages since the last finished answer, so clarifications add up. */
function pendingComplaint(history: ChatTurn[], message: string) {
  const parts = [message];
  for (let i = history.length - 1; i >= 0; i--) {
    const turn = history[i];
    if (turn.role === "assistant" && turn.meta?.kind !== "clarify") break;
    if (turn.role === "user") parts.unshift(turn.content);
  }
  return parts.join(". ");
}

function triageReply(text: string, age: number | null): AssistantReply {
  const r = triage(text, age);
  const spec = SPECIALTIES[r.specialty];
  const lines = [
    r.lowConfidence
      ? "Белгілер бір мамандыққа нақты сәйкес келмейді, сондықтан алдымен **терапевтке** жүгінген дұрыс — ол қажет болса тар маманға жолдайды."
      : `Сипаттауыңыз бойынша сізге **${spec.name}** (${spec.about.toLowerCase()}) қарағаны дұрыс.`,
    `Шұғылдығы: **${URGENCY_TEXT[r.urgency]}**.`,
  ];
  if (r.reasons.length) lines.push(`Ескерілген белгілер: ${r.reasons.join("; ")}.`);
  if (r.urgency === "ORANGE") lines.push("Жағдайыңыз нашарласа, кезек күтпей 103-ке қоңырау шалыңыз.");
  lines.push(DISCLAIMER);
  return {
    content: lines.join("\n\n"),
    meta: {
      kind: "triage", urgency: r.urgency, specialty: r.specialty, specialtyName: spec.name, confidence: r.confidence,
      actions: [{ label: `${spec.name}ке жазылу`, to: `/patient/doctors?specialty=${r.specialty}` }],
    },
    source: "demo",
  };
}

export function demoReply(message: string, history: ChatTurn[], ctx: { age: number | null; labs?: { testCode: string; value: number; unit: string; status: string }[] }): AssistantReply {
  const text = message.trim();
  const complaint = pendingComplaint(history, text);

  // 1. Safety first: red flags in anything the user has said in this complaint
  const u = assessUrgency(complaint, ctx.age);
  if (u.urgency === "RED") {
    return {
      content: [
        "⚠️ **Бұл шұғыл жағдай болуы мүмкін.**",
        `Белгілер: ${u.redFlags.join("; ")}.`,
        "**Дереу 103 нөміріне қоңырау шалыңыз** немесе жақын аурухананың қабылдау бөліміне барыңыз. Онлайн жазылуды күтпеңіз. Жалғыз болсаңыз — жанындағы адамға хабарлаңыз, есікті ашық қалдырыңыз.",
      ].join("\n\n"),
      meta: { kind: "emergency", urgency: "RED", actions: [{ label: "103-ке қоңырау", to: "tel:103" }] },
      source: "demo",
    };
  }

  // 2. Lab term explanation (uses the patient's own latest value if present)
  const lab = findLabTest(text);
  if (lab && /не|деген|түсіндір|что|значит|қалыпты|норма|нәтиже|анализ|талдау|\?/iu.test(text)) {
    const mine = ctx.labs?.find((l) => l.testCode === lab.code);
    const lines = [`**${lab.name}** — ${lab.explain}`, `Ересектердегі шамамен қалыпты аралық: ${lab.min}–${lab.max} ${lab.unit}.`];
    if (mine) {
      const st = mine.status === "LOW" ? "қалыптан төмен" : mine.status === "HIGH" ? "қалыптан жоғары" : "қалыпты аралықта";
      lines.push(`Сіздің соңғы нәтижеңіз: **${mine.value} ${mine.unit}** — ${st}. Мұны жасыңызға, жынысыңызға және басқа көрсеткіштерге қарап дәрігер бағалайды.`);
    }
    lines.push(DISCLAIMER);
    return { content: lines.join("\n\n"), meta: { kind: "lab", actions: [{ label: "Талдау нәтижелерім", to: "/patient/labs" }] }, source: "demo" };
  }

  // 3. Requests for treatment / dosage are refused politely
  // Dosage / treatment questions: the refusal ALWAYS comes first, general info may follow.
  const DRUGS = INFO[INFO.length - 1];
  if (DRUGS.re.test(text)) {
    const topic = INFO.slice(0, -1).find((i) => i.re.test(text));
    return { content: [DRUGS.text, topic?.text, DISCLAIMER].filter(Boolean).join("\n\n"), meta: { kind: "refuse" }, source: "demo" };
  }
  // "қызу жоқ" must not trigger the fever advice: match general info on the text without negated symptoms
  const info = INFO.slice(0, -1).find((i) => i.re.test(stripNegations(text)));

  if (GREETING.test(text) && text.split(/\s+/).length <= 3) {
    return {
      content: "Сәлеметсіз бе! Мен AI Емхананың көмекшісімін. Белгілеріңізді өз сөзіңізбен жазыңыз — қай дәрігерге және қаншалықты тез бару керегін айтамын. Талдау нәтижесіндегі терминдерді де түсіндіре аламын (мысалы: «гемоглобин деген не?»).\n\nМен диагноз қоймаймын және дәрі тағайындамаймын.",
      meta: { kind: "greeting" }, source: "demo",
    };
  }

  // 4. Symptoms: ask clarifying questions once if the description is short / unclear
  const words = complaint.split(/\s+/).filter(Boolean).length;
  const alreadyClarified = history.slice(-2).some((h) => h.meta?.kind === "clarify");
  const r = triage(complaint, ctx.age);
  if (!alreadyClarified && (words < 6 || r.lowConfidence) && !info) {
    const qs = CLARIFY[r.lowConfidence ? "default" : r.specialty] ?? CLARIFY.default;
    return {
      content: `Түсіндім. Дәлірек бағыттау үшін бірнеше сұрақ:\n\n${qs.map((q, i) => `${i + 1}. ${q}`).join("\n")}`,
      meta: { kind: "clarify", specialty: r.specialty },
      source: "demo",
    };
  }

  const reply = triageReply(complaint, ctx.age);
  if (info) reply.content = `${info.text}\n\n${reply.content}`;
  return reply;
}

const SYSTEM = `Сен — «AI Емхана» сервисінің медициналық көмекшісісің (Қазақстан). Пациентпен оның тілінде сөйлес
(әдетте қазақша; пациент орысша жазса — орысша). Қысқа, жылы, түсінікті жаз: 2–6 сөйлем немесе қысқа тізім.
ҚАТАҢ ЕРЕЖЕЛЕР:
1. Диагноз қойма. «Сізде пәленше ауруы бар» деме — тек «мұндай белгілерді маман қарағаны дұрыс» де.
2. Дәрі атауын ұсынба, дәрі мөлшерін, қабылдау жиілігін ешқашан айтпа. Ем тағайындама.
3. Төмендегі «ЖҮЙЕ ШЕШІМІ» бөліміндегі маман мен шұғылдықты ӨЗГЕРТПЕ, сол маманның атауын жауапта міндетті түрде ата.
4. Өмірге қауіп белгілері айтылса — «дереу 103-ке қоңырау шалыңыз» де.
5. Медицинадан тыс сұрақтарға қысқа жауап беріп, денсаулық тақырыбына қайтар.
6. Жауаптың соңында бір жолмен ескерт: бұл диагноз емес, шешімді дәрігер қабылдайды.
Markdown-тан тек **қалың** мен тізімді қолдан.`;

const DOSAGE = /\d+([.,]\d+)?\s*(мг|mg|мкг|mcg|мл|ml|г\b|гр\b|таблетк|таб\.|капсул|тамшы)|күніне\s*\d|рет\s+іш|раз[а]?\s+в\s+день|дозас|дозировк/iu;

function decisionFacts(r: AssistantReply): string {
  const m = r.meta;
  const lines = [`Жауап түрі: ${m.kind}.`];
  if (m.kind === "triage") {
    lines.push(`Ұсынылатын маман: ${m.specialtyName} (міндетті түрде атау керек).`);
    if (m.urgency) lines.push(`Шұғылдық: ${URGENCY_TEXT[m.urgency]}.`);
  }
  if (m.kind === "clarify") lines.push("Әлі маман ұсынба. Пациенттен төмендегі нақтылаушы сұрақтарды қой (өз сөзіңмен, нөмірлеп).");
  if (m.kind === "refuse") lines.push("Дәрі мен мөлшер туралы сұрақты сыпайы түрде қабылдама: бұл тек дәрігердің құзыреті.");
  if (m.kind === "lab") lines.push("Талдау көрсеткішін түсіндір. Сандарды тек төмендегі дайын жауаптан ал, өзгертпе.");
  lines.push("Дайын қауіпсіз жауап (фактілерді осыдан ал):", r.content);
  return lines.join("\n");
}

/** Checks the LLM text against the safety decision. Returns null if it must be rejected. */
export function acceptLlmText(text: string, r: AssistantReply): string | null {
  if (DOSAGE.test(text)) return null;
  if (r.meta.kind === "triage" && r.meta.specialtyName) {
    const stem = r.meta.specialtyName.toLowerCase().slice(0, 5);
    if (!text.toLowerCase().includes(stem)) return null;
  }
  return /диагноз емес|не является диагнозом|не диагноз/iu.test(text) ? text : `${text}\n\n${DISCLAIMER}`;
}

export async function reply(message: string, history: ChatTurn[], ctx: Parameters<typeof demoReply>[2]): Promise<AssistantReply> {
  await warm([message.trim(), pendingComplaint(history, message.trim())]);   // optional Python model
  const r = demoReply(message, history, ctx);
  if (r.meta.kind === "emergency") return r;          // emergencies are never sent to an LLM
  const turns: LlmTurn[] = history.slice(-8).map((h) => ({ role: h.role === "user" ? "user" : "model", text: h.content.slice(0, 1500) }));
  while (turns.length && turns[0].role !== "user") turns.shift();     // Gemini expects the dialog to start with the user
  const ageLine = ctx.age != null ? `Пациенттің жасы: ${ctx.age}.` : "Жасы белгісіз.";
  turns.push({ role: "user", text: message });
  const text = await generate(`${SYSTEM}\n\n${ageLine}\n\nЖҮЙЕ ШЕШІМІ:\n${decisionFacts(r)}`, turns);
  const ok = text ? acceptLlmText(text, r) : null;
  return ok ? { ...r, content: ok, source: "gemini" } : r;
}
