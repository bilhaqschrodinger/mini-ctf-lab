import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createSession } from "@/lib/session";
import {
  checkRateLimit,
  getClientIp,
  verifySameOrigin,
} from "@/lib/security";

const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Username atau email wajib diisi").max(254),
  password: z.string().min(1, "Kata sandi wajib diisi").max(128),
});

// Precomputed dummy Argon2id hash to equalize response timing when user is not found
let dummyHashCache: string | null = null;
function getDummyHash(): string {
  if (!dummyHashCache) {
    dummyHashCache = hashPassword("dummy-password-for-timing-equalization");
  }
  return dummyHashCache;
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid" }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Username/email dan kata sandi wajib diisi." },
      { status: 400 }
    );
  }

  const { identifier, password } = parsed.data;
  const normalizedIdentifier = identifier.toLowerCase();
  const ip = getClientIp(req);

  const ipLimit = checkRateLimit(`auth:login:ip:${ip}`, 20, 5 * 60_000);
  const accountLimit = checkRateLimit(
    `auth:login:id:${ip}:${normalizedIdentifier}`,
    8,
    5 * 60_000
  );

  if (!ipLimit.allowed || !accountLimit.allowed) {
    const retryAfter = Math.max(ipLimit.retryAfterSec, accountLimit.retryAfterSec);
    return NextResponse.json(
      { error: "Terlalu banyak percobaan masuk. Tunggu beberapa menit." },
      { status: 429, headers: { "Retry-After": String(retryAfter) } }
    );
  }

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: normalizedIdentifier }, { username: identifier }],
    },
    select: {
      id: true,
      username: true,
      email: true,
      role: true,
      passwordHash: true,
    },
  });

  const passwordValid = user
    ? verifyPassword(password, user.passwordHash)
    : verifyPassword(password, getDummyHash()) && false;

  if (!user || !passwordValid) {
    return NextResponse.json(
      { error: "Kredensial tidak valid." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  await createSession(user.id);

  return NextResponse.json(
    {
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
      },
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
