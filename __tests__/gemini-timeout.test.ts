/**
 * Unit tests — opt-in TOTAL time budget of callGemini (totalTimeoutMs), and
 * that the existing per-request `timeoutMs` keeps its own behaviour.
 * FULLY MOCKED — global fetch is replaced; no real network / AI is touched.
 */
process.env.GEMINI_API_KEY = "test-only-key";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { callGemini, callGeminiDetailed } = require("@/app/lib/gemini") as typeof import("@/app/lib/gemini");

const realFetch = global.fetch;
afterEach(() => { global.fetch = realFetch; });

/** fetch that never answers on its own, only rejects when aborted. */
function hangingFetch() {
  return jest.fn((_url: string, init?: RequestInit) => new Promise<Response>((_res, rej) => {
    init?.signal?.addEventListener("abort", () => {
      const e = new Error("aborted"); e.name = "TimeoutError"; rej(e);
    });
  }));
}

const okFetch = (text: string) => jest.fn().mockResolvedValue({
  ok: true,
  json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }),
});

describe("callGemini totalTimeoutMs", () => {
  it("gives up with a 'timeout' failure once the total budget is used, without trying more models", async () => {
    const f = hangingFetch();
    global.fetch = f as unknown as typeof fetch;
    const t0 = Date.now();
    const r = await callGeminiDetailed("hi", { totalTimeoutMs: 150 });
    expect(r).toEqual({ text: "", failure: "timeout" });
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("returns the answer when it arrives within the budget", async () => {
    global.fetch = okFetch("{\"passed\":true}") as unknown as typeof fetch;
    await expect(callGemini("hi", { totalTimeoutMs: 5000 })).resolves.toBe("{\"passed\":true}");
  });

  it("without any timeout no abort signal is sent (unchanged behaviour)", async () => {
    const f = okFetch("ok");
    global.fetch = f as unknown as typeof fetch;
    await callGemini("hi");
    expect(f.mock.calls[0][1].signal).toBeUndefined();
  });

  it("per-request timeoutMs alone still moves on to the next model (unchanged behaviour)", async () => {
    const f = hangingFetch();
    global.fetch = f as unknown as typeof fetch;
    const r = await callGeminiDetailed("hi", { timeoutMs: 50 });
    expect(r.failure).toBe("timeout");
    expect(f.mock.calls.length).toBeGreaterThan(1); // every model in the chain is tried
  });
});
