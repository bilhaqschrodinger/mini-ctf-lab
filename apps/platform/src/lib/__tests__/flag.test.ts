import { describe, expect, it } from "vitest";
import { hashFlag, verifyFlag } from "@/lib/flag";

describe("flag hashing & verification", () => {
  it("produces deterministic 64-char hex HMAC-SHA256 digest and trims whitespace", () => {
    const h1 = hashFlag("CTF{sample_flag}");
    const h2 = hashFlag("  CTF{sample_flag}\n");
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
    expect(h1).toBe(h2);
  });

  it("verifies matching flag and rejects wrong or malformed hashes", () => {
    const stored = hashFlag("CTF{exact_match_test}");
    expect(verifyFlag("CTF{exact_match_test}", stored)).toBe(true);
    expect(verifyFlag("  CTF{exact_match_test} ", stored)).toBe(true);
    expect(verifyFlag("CTF{wrong_flag}", stored)).toBe(false);
    expect(verifyFlag("CTF{exact_match_test}", "not-a-valid-hex")).toBe(false);
    expect(verifyFlag("CTF{exact_match_test}", stored.slice(0, 62))).toBe(false);
  });
});
