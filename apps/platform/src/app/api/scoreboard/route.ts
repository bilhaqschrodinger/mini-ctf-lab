import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { computeScoreboard } from "@/lib/scoreboard";

export async function GET() {
  const players = await prisma.user.findMany({
    where: {
      role: Role.PLAYER,
    },
    select: {
      id: true,
      username: true,
      solves: {
        select: {
          solvedAt: true,
          challenge: {
            select: {
              points: true,
            },
          },
        },
      },
      hintUnlocks: {
        select: {
          hint: {
            select: {
              cost: true,
            },
          },
        },
      },
    },
  });

  const scoreboard = computeScoreboard(players);

  return NextResponse.json(
    {
      scoreboard,
      generatedAt: new Date().toISOString(),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
