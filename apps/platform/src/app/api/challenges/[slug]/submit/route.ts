import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyFlag } from "@/lib/flag";
import { getSessionContext } from "@/lib/session";
import { verifySameOrigin } from "@/lib/security";

const submitSchema = z.object({
  flag: z
    .string()
    .trim()
    .min(1, "Flag wajib diisi")
    .max(256, "Flag terlalu panjang"),
});

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_ATTEMPTS = 5;

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;

  const { slug } = await params;
  if (!slug || slug.length > 100 || !/^[a-z0-9-]+$/.test(slug)) {
    return NextResponse.json(
      { error: "Challenge slug tidak valid" },
      { status: 400 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid" },
      { status: 400 }
    );
  }

  const parsed = submitSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Flag wajib diisi" }, { status: 400 });
  }
  const submittedFlag = parsed.data.flag;

  const challenge = await prisma.challenge.findFirst({
    where: { slug, isActive: true },
    select: {
      id: true,
      points: true,
      flagHash: true,
    },
  });

  if (!challenge) {
    return NextResponse.json(
      { error: "Challenge tidak ditemukan" },
      { status: 404 }
    );
  }

  const oneMinuteAgo = new Date(Date.now() - RATE_LIMIT_WINDOW_MS);
  const recentAttempts = await prisma.submissionLog.count({
    where: {
      userId,
      challengeId: challenge.id,
      submittedAt: { gte: oneMinuteAgo },
    },
  });

  if (recentAttempts >= RATE_LIMIT_MAX_ATTEMPTS) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan. Tunggu 1 menit." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

  const existingSolve = await prisma.solve.findUnique({
    where: { userId_challengeId: { userId, challengeId: challenge.id } },
    select: { id: true },
  });

  if (existingSolve) {
    return NextResponse.json(
      {
        status: "already_solved",
        message: "Challenge ini sudah kamu selesaikan.",
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const isCorrect = verifyFlag(submittedFlag, challenge.flagHash);

  if (!isCorrect) {
    await prisma.submissionLog.create({
      data: { userId, challengeId: challenge.id, isCorrect: false },
    });

    return NextResponse.json(
      { status: "wrong", message: "Flag salah. Coba inspeksi lagi!" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    await prisma.$transaction([
      prisma.submissionLog.create({
        data: { userId, challengeId: challenge.id, isCorrect: true },
      }),
      prisma.solve.create({
        data: { userId, challengeId: challenge.id },
      }),
    ]);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        {
          status: "already_solved",
          message: "Challenge ini sudah kamu selesaikan.",
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    console.error("Flag submission transaction error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan internal." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      status: "correct",
      message: `Mantap! +${challenge.points} poin.`,
      points: challenge.points,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
