import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionContext } from "@/lib/session";
import { verifySameOrigin } from "@/lib/security";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;

  const { id } = await params;
  if (!id || id.length > 64) {
    return NextResponse.json(
      { error: "ID hint tidak valid" },
      { status: 400 }
    );
  }

  const hint = await prisma.hint.findFirst({
    where: {
      id,
      challenge: {
        isActive: true,
      },
    },
    select: {
      id: true,
      order: true,
      cost: true,
      content: true,
      challengeId: true,
    },
  });

  if (!hint) {
    return NextResponse.json(
      { error: "Hint tidak ditemukan" },
      { status: 404 }
    );
  }

  const existingUnlock = await prisma.hintUnlock.findUnique({
    where: { userId_hintId: { userId, hintId: hint.id } },
    select: { unlockedAt: true },
  });

  if (existingUnlock) {
    return NextResponse.json(
      {
        status: "already_unlocked",
        hint: {
          id: hint.id,
          order: hint.order,
          cost: hint.cost,
          content: hint.content,
          unlockedAt: existingUnlock.unlockedAt.toISOString(),
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const unlock = await prisma.hintUnlock.create({
      data: {
        userId,
        hintId: hint.id,
      },
      select: {
        unlockedAt: true,
      },
    });

    return NextResponse.json(
      {
        status: "unlocked",
        hint: {
          id: hint.id,
          order: hint.order,
          cost: hint.cost,
          content: hint.content,
          unlockedAt: unlock.unlockedAt.toISOString(),
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        {
          status: "already_unlocked",
          hint: {
            id: hint.id,
            order: hint.order,
            cost: hint.cost,
            content: hint.content,
          },
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    console.error("Hint unlock error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan internal." },
      { status: 500 }
    );
  }
}
