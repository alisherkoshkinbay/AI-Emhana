/**
 * Checks the real AI connection:   cd backend && npm run ai:check
 * 1) is GEMINI_API_KEY set  2) which models the key can use  3) a test question through the same safety layer.
 */
import { config } from "../src/config.js";
import { discoverModel, generate, llmStatus } from "../src/services/llm.js";
import { reply } from "../src/services/assistant.js";

if (!config.geminiApiKey) {
  console.log("GEMINI_API_KEY бос → AI көмекші ДЕМО режимде.\nКілт алу: https://aistudio.google.com/apikey, сосын backend/.env файлына GEMINI_API_KEY=... деп жазыңыз.");
  process.exit(1);
}
console.log(`Модель (.env): ${config.geminiModel}`);
const found = await discoverModel().catch((e) => { console.log("Модельдер тізімін алу мүмкін болмады:", e.message); return null; });
console.log(`Кілтке қолжетімді ұсынылатын модель: ${found ?? "—"}`);
const hello = await generate("Answer in one short Kazakh sentence.", [{ role: "user", text: "Сәлем! Сен жұмыс істеп тұрсың ба?" }]);
if (!hello) { console.log("✗ Gemini жауап бермеді:", llmStatus().lastError); process.exit(1); }
console.log(`✓ Gemini жауап берді (${llmStatus().model}): ${hello}`);
const r = await reply("Үш күн болды тамағым ауырады, жұтынғанда ауырады, қызуым 37,8", [], { age: 23 });
console.log(`\nТест сұрақ → көз: ${r.source}, маман: ${r.meta.specialtyName ?? "—"}\n${r.content}`);
