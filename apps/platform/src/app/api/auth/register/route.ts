import { NextResponse } from "next/server";
import { Prisma, Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/password";
import { createSession } from "@/lib/session";
import {
  checkRateLimit,
  getClientIp,
  verifySameOrigin,
} from "@/lib/security";

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username minimal 3 karakter")
    .max(24, "Username maksimal 24 karakter")
    .regex(
      /^[a-zA-Z0-9_-]+$/,
      "Username hanya boleh huruf, angka, underscore, dan tanda hubung"
    ),
  email: z.string().trim().toLowerCase().email("Format email tidak valid").max(254),
  password: z
    .string()
    .min(10, "Kata sandi minimal 10 karakter")
    .max(128, "Kata sandi maksimal 128 karakter"),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const ip = getClientIp(req);
  const limit = checkRateLimit(`auth:register:${ip}`, 10, 15 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan registrasi. Coba lagi nanti." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid" }, { status: 400 });
  }

  const parsed = registerSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi gagal",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const { username, email, password } = parsed.data;
  const passwordHash = hashPassword(password);

  try {
    const user = await prisma.user.create({
      data: {
        username,
        email,
        passwordHash,
        role: Role.PLAYER,
      },
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
      },
    });

    await createSession(user.id);

    return NextResponse.json(
      { user },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Username atau email sudah terdaftar." },
        { status: 409 }
      );
    }

    console.error("Register error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan internal." },
      { status: 500 }
    );
  }
}
