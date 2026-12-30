import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/password";

describe("Argon2id password hashing", () => {
  it("hashes passwords with unique random salts and verifies accurately", () => {
    const h1 = hashPassword("SuperSecretPass123!");
    const h2 = hashPassword("SuperSecretPass123!");

    expect(h1).toMatch(/^argon2id\$m=65536,t=3,p=1\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    expect(h1).not.toBe(h2);

    expect(verifyPassword("SuperSecretPass123!", h1)).toBe(true);
    expect(verifyPassword("SuperSecretPass123!", h2)).toBe(true);
    expect(verifyPassword("WrongPassword123!", h1)).toBe(false);
  });

  it("rejects malformed stored password strings", () => {
    expect(verifyPassword("anything", "plain-text-password")).toBe(false);
    expect(verifyPassword("anything", "argon2id$bad$00$00")).toBe(false);
  });
});
