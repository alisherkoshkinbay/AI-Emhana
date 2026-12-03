/** Real-AI layer: Gemini is mocked (no network, no key needed), the safety rules are real. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { reply } from "../src/services/assistant.js";
import { llmStatus, resetLlmState } from "../src/services/llm.js";

const gemini = (text: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  config.geminiApiKey = "test-key";
  config.geminiModel = "gemini-test-flash";
  resetLlmState();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { vi.unstubAllGlobals(); config.geminiApiKey = ""; });

const SORE = "Үш күн болды тамағым ауырады, жұтынғанда ауырады, қызуым 37,8";

describe("Gemini mode", () => {
  it("uses the LLM text when it keeps the specialist and has no dosages", async () => {
    fetchMock.mockResolvedValue(gemini("Түсіндім, бұл жағымсыз жағдай. Сізге **ЛОР-дәрігер** қарағаны дұрыс, 1–2 күн ішінде жазылыңыз."));
    const r = await reply(SORE, [], { age: 23 });
    expect(r.source).toBe("gemini");
    expect(r.meta.specialty).toBe("ent");                 // decision comes from our model, not the LLM
    expect(r.content).toMatch(/диагноз емес/);            // disclaimer is enforced
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.systemInstruction.parts[0].text).toMatch(/ЛОР/);
    expect(JSON.stringify(body)).not.toMatch(/Айдана|patient@/);   // no personal data is sent
    expect(fetchMock.mock.calls[0][1].headers["x-goog-api-key"]).toBe("test-key");
    expect(fetchMock.mock.calls[0][0]).not.toMatch(/key=/);        // key is not in the URL
  });

  it("emergencies never reach the LLM", async () => {
    const r = await reply("кеудем қысып ауырады, тыныс ала алмаймын", [], { age: 60 });
    expect(r.meta.kind).toBe("emergency");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects LLM text with a dosage and falls back to the safe answer", async () => {
    fetchMock.mockResolvedValue(gemini("ЛОР-дәрігерге барыңыз. Әзірге парацетамол 500 мг күніне 3 рет ішіңіз."));
    const r = await reply(SORE, [], { age: 23 });
    expect(r.source).toBe("demo");
    expect(r.content).not.toMatch(/500 мг/);
  });

  it("rejects LLM text that changes the specialist", async () => {
    fetchMock.mockResolvedValue(gemini("Сізге кардиологқа бару керек."));
    const r = await reply(SORE, [], { age: 23 });
    expect(r.source).toBe("demo");
  });

  it("finds a working model when the configured one is retired (404)", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "models/gemini-test-flash is not found" } }), { status: 404 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ models: [
        { name: "models/gemini-9.0-flash-preview", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-8.5-flash", supportedGenerationMethods: ["generateContent"] },
        { name: "models/text-embedding-004", supportedGenerationMethods: ["embedContent"] },
      ] }), { status: 200 }))
      .mockResolvedValueOnce(gemini("Сізге ЛОР-дәрігер қарағаны дұрыс."));
    const r = await reply(SORE, [], { age: 23 });
    expect(r.source).toBe("gemini");
    expect(llmStatus().model).toBe("gemini-8.5-flash");   // stable preferred over preview
  });

  it("asks for low thinking, ignores thought parts, and has a big enough token limit", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [
      { text: "ойланып жатырмын...", thought: true }, { text: "Сізге ЛОР-дәрігер қарағаны дұрыс." }] } }] }), { status: 200 }));
    const r = await reply(SORE, [], { age: 23 });
    expect(r.source).toBe("gemini");
    expect(r.content).not.toMatch(/ойланып/);
    const cfg = JSON.parse(fetchMock.mock.calls[0][1].body).generationConfig;
    expect(cfg.thinkingConfig).toEqual({ thinkingLevel: "low" });
    expect(cfg.maxOutputTokens).toBeGreaterThanOrEqual(4096);
  });

  it("retries without thinkingConfig on models that do not support it", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "Unknown name thinkingLevel at generation_config.thinking_config" } }), { status: 400 }))
      .mockResolvedValueOnce(gemini("Сізге ЛОР-дәрігер қарағаны дұрыс."));
    const r = await reply(SORE, [], { age: 23 });
    expect(r.source).toBe("gemini");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).generationConfig.thinkingConfig).toBeUndefined();
  });

  it("empty answer is reported with its reason", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [] } }] }), { status: 200 }));
    const r = await reply(SORE, [], { age: 23 });
    expect(r.source).toBe("demo");
    expect(llmStatus().lastError).toMatch(/MAX_TOKENS/);
  });

  it("503 'high demand': retries, then switches to another available model", async () => {
    const busy = () => new Response(JSON.stringify({ error: { message: "This model is currently experiencing high demand." } }), { status: 503 });
    fetchMock
      .mockResolvedValueOnce(busy()).mockResolvedValueOnce(busy())
      .mockResolvedValueOnce(new Response(JSON.stringify({ models: [
        { name: "models/gemini-test-flash", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-9.0-flash-lite", supportedGenerationMethods: ["generateContent"] },
      ] }), { status: 200 }))
      .mockResolvedValueOnce(gemini("Сізге ЛОР-дәрігер қарағаны дұрыс."));
    const r = await reply(SORE, [], { age: 23 });
    expect(r.source).toBe("gemini");
    expect(llmStatus()).toMatchObject({ model: "gemini-9.0-flash-lite", lastError: null });
  });

  it("invalid key is not retried", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: { message: "API key not valid." } }), { status: 400 }));
    const r = await reply(SORE, [], { age: 23 });
    expect(r.source).toBe("demo");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(llmStatus().lastError).toMatch(/API key not valid/);
  });

  it("network error -> demo answer, error is visible in status", async () => {
    fetchMock.mockRejectedValue(new Error("network down"));
    const r = await reply(SORE, [], { age: 23 });
    expect(r.source).toBe("demo");
    expect(llmStatus()).toMatchObject({ mode: "gemini", lastError: "network down" });
  });
});
