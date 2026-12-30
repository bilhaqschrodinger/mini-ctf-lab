import { beforeEach, describe, expect, it } from "vitest";
import {
  checkRateLimit,
  resetRateLimitsForTest,
  verifySameOrigin,
} from "@/lib/security";

describe("security helpers", () => {
  beforeEach(() => {
    resetRateLimitsForTest();
  });

  it("enforces sliding-window rate limits", () => {
    const t0 = 1_000_000;
    expect(checkRateLimit("k1", 2, 60_000, t0).allowed).toBe(true);
    expect(checkRateLimit("k1", 2, 60_000, t0 + 1000).allowed).toBe(true);
    const blocked = checkRateLimit("k1", 2, 60_000, t0 + 2000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);

    // After window passes, allowed again
    expect(checkRateLimit("k1", 2, 60_000, t0 + 61_000).allowed).toBe(true);
  });

  it("validates Origin and Sec-Fetch-Site for CSRF protection", () => {
    const sameOriginReq = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
        "sec-fetch-site": "same-origin",
      },
    });
    expect(verifySameOrigin(sameOriginReq)).toBe(true);

    const crossOriginReq = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "https://evil.example",
      },
    });
    expect(verifySameOrigin(crossOriginReq)).toBe(false);

    const crossSiteFetchReq = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        "sec-fetch-site": "cross-site",
      },
    });
    expect(verifySameOrigin(crossSiteFetchReq)).toBe(false);
  });
});
