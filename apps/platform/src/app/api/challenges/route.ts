import { NextResponse } from "next/server";
import { Category, Difficulty } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionContext } from "@/lib/session";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const categoryParam = url.searchParams.get("category")?.toUpperCase();
  const difficultyParam = url.searchParams.get("difficulty")?.toUpperCase();

  let category: Category | undefined;
  if (categoryParam) {
    if (!(categoryParam in Category)) {
      return NextResponse.json(
        { error: "Parameter category tidak valid" },
        { status: 400 }
      );
    }
    category = categoryParam as Category;
  }

  let difficulty: Difficulty | undefined;
  if (difficultyParam) {
    if (!(difficultyParam in Difficulty)) {
      return NextResponse.json(
        { error: "Parameter difficulty tidak valid" },
        { status: 400 }
      );
    }
    difficulty = difficultyParam as Difficulty;
  }

  const session = await getSessionContext();
  const userId = session?.user.id ?? null;

  const [challenges, userSolves, userHintUnlocks] = await Promise.all([
    prisma.challenge.findMany({
      where: {
        isActive: true,
        ...(category ? { category } : {}),
        ...(difficulty ? { difficulty } : {}),
      },
      orderBy: [{ points: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        slug: true,
        title: true,
        description: true,
        category: true,
        difficulty: true,
        points: true,
        targetUrl: true,
        hints: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            order: true,
            cost: true,
            content: true,
          },
        },
        _count: {
          select: {
            solves: true,
          },
        },
      },
    }),
    userId
      ? prisma.solve.findMany({
          where: { userId },
          select: { challengeId: true, solvedAt: true },
        })
      : Promise.resolve([]),
    userId
      ? prisma.hintUnlock.findMany({
          where: { userId },
          select: { hintId: true },
        })
      : Promise.resolve([]),
  ]);

  const solvedMap = new Map(
    userSolves.map((s) => [s.challengeId, s.solvedAt.toISOString()])
  );
  const unlockedHintIds = new Set(userHintUnlocks.map((u) => u.hintId));

  const payload = challenges.map((challenge) => ({
    id: challenge.id,
    slug: challenge.slug,
    title: challenge.title,
    description: challenge.description,
    category: challenge.category,
    difficulty: challenge.difficulty,
    points: challenge.points,
    targetUrl: challenge.targetUrl,
    solveCount: challenge._count.solves,
    solved: solvedMap.has(challenge.id),
    solvedAt: solvedMap.get(challenge.id) ?? null,
    hints: challenge.hints.map((hint) => {
      const unlocked = unlockedHintIds.has(hint.id);
      return {
        id: hint.id,
        order: hint.order,
        cost: hint.cost,
        unlocked,
        content: unlocked ? hint.content : null,
      };
    }),
  }));

  return NextResponse.json(
    { challenges: payload },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
