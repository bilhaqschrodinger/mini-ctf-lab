import crypto from "crypto";

const DEV_FALLBACK_PEPPER = "dev-only-change-this-flag-pepper-min-32-chars";

function getFlagPepper(): string {
  const pepper = process.env.FLAG_PEPPER;

  if (process.env.NODE_ENV === "production") {
    if (!pepper || pepper.length < 32) {
      throw new Error(
        "FLAG_PEPPER must be configured with at least 32 characters in production"
      );
    }
    return pepper;
  }

  return pepper && pepper.length > 0 ? pepper : DEV_FALLBACK_PEPPER;
}

export function hashFlag(rawFlag: string): string {
  return crypto
    .createHmac("sha256", getFlagPepper())
    .update(rawFlag.trim())
    .digest("hex");
}

export function verifyFlag(submittedFlag: string, storedHash: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(storedHash)) {
    return false;
  }

  const candidateHash = hashFlag(submittedFlag);
  const a = Buffer.from(candidateHash, "hex");
  const b = Buffer.from(storedHash, "hex");

  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
