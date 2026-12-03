/** Python AI service integration: the service is mocked here; ai-service/test_model.py tests the model itself. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { pythonProbs, pythonStatus, resetMlClient, warm } from "../src/services/ml-client.js";
import { triage } from "../src/services/triage.js";

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status });
let f: ReturnType<typeof vi.fn>;
beforeEach(() => { config.aiServiceUrl = "http://py.test"; resetMlClient(); f = vi.fn(); vi.stubGlobal("fetch", f); });
afterEach(() => { vi.unstubAllGlobals(); config.aiServiceUrl = ""; resetMlClient(); });

describe("Python ML service", () => {
  it("ensemble: Python probabilities join the Node.js model", async () => {
    f.mockResolvedValueOnce(json({ ok: true, model: "LogReg", metrics: { accuracy: 0.67 } }))
      .mockResolvedValueOnce(json({ probs: [{ ent: 0.95, therapy: 0.05 }] }));
    await warm(["Тамағым ауырады"]);
    expect(pythonProbs("тамағым ауырады")).toMatchObject({ ent: 0.95 });
    const r = triage("Тамағым ауырады");
    expect(r.models).toEqual(["Naive Bayes (Node.js)", "LogReg (Python)"]);
    expect(r.specialty).toBe("ent");
    expect(pythonStatus()).toMatchObject({ up: true, model: "LogReg" });
  });

  it("service down -> Node.js model only, no error", async () => {
    f.mockRejectedValue(new Error("ECONNREFUSED"));
    await warm(["Тамағым ауырады"]);
    const r = triage("Тамағым ауырады");
    expect(r.models).toEqual(["Naive Bayes (Node.js)"]);
    expect(r.specialty).toBe("ent");
    expect(pythonStatus().up).toBe(false);
  });

  it("red flags do not depend on the Python model", async () => {
    f.mockResolvedValueOnce(json({ ok: true })).mockResolvedValueOnce(json({ probs: [{ dermatology: 1 }] }));
    await warm(["кеудем қысып ауырады, тыныс ала алмаймын"]);
    expect(triage("кеудем қысып ауырады, тыныс ала алмаймын").urgency).toBe("RED");
  });
});
