import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, fetchApi } from "@/lib/api/client";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("fetchApi network failures", () => {
  it("maps a dropped connection to a friendly ApiError", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const err = (await fetchApi("/garments").catch((e: Error) => e)) as Error;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.message).toMatch(/cannot reach the server/i);
    expect(err.message).not.toMatch(/failed to fetch/i);
  });

  it("times out a hung request and warns that a write may have been saved", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn((_u: string, init: RequestInit) => new Promise((_res, rej) => init.signal!.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError"))))),
    );
    const pending = fetchApi("/bookings", { method: "POST", body: "{}" }).catch((e: Error) => e);
    await vi.advanceTimersByTimeAsync(31_000);
    const err = (await pending) as Error;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.message).toMatch(/may or may not have saved/i);
  });

  it("rethrows when the caller cancels on purpose", async () => {
    const ctl = new AbortController();
    vi.stubGlobal(
      "fetch",
      vi.fn((_u: string, init: RequestInit) => new Promise((_res, rej) => init.signal!.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError"))))),
    );
    const pending = fetchApi("/garments", { signal: ctl.signal }).catch((e: Error) => e);
    ctl.abort();
    const err = (await pending) as Error;
    expect(err).not.toBeInstanceOf(ApiError);
    expect(err.name).toBe("AbortError");
  });
});
