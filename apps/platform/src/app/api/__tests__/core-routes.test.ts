import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashFlag } from "@/lib/flag";

const { mockPrisma, mockGetSessionContext } = vi.hoisted(() => ({
  mockPrisma: {
    challenge: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
    submissionLog: {
      count: vi.fn(),
      create: vi.fn(),
    },
    solve: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
    },
    hint: {
      findFirst: vi.fn(),
    },
    hintUnlock: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  },
  mockGetSessionContext: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/lib/session", () => ({
  getSessionContext: mockGetSessionContext,
}));

import { GET as getChallenges } from "@/app/api/challenges/route";
import { POST as submitFlag } from "@/app/api/challenges/[slug]/submit/route";
import { POST as unlockHint } from "@/app/api/hints/[id]/unlock/route";

describe("Core CTF API routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("GET /api/challenges masks locked hints and exposes only unlocked hints for current user", async () => {
    mockGetSessionContext.mockResolvedValue({
      sessionId: "sess-1",
      user: { id: "user-1", username: "player1", email: "p1@test.local", role: "PLAYER" },
    });

    mockPrisma.challenge.findMany.mockResolvedValue([
      {
        id: "ch-1",
        slug: "01-idor-receipt",
        title: "Receipt Access Control",
        description: "Desc",
        category: "WEB",
        difficulty: "EASY",
        points: 100,
        targetUrl: "http://localhost:8001",
        hints: [
          { id: "h-1", order: 1, cost: 15, content: "Unlocked hint text" },
          { id: "h-2", order: 2, cost: 25, content: "Secret locked hint" },
        ],
        _count: { solves: 3 },
      },
    ]);
    mockPrisma.solve.findMany.mockResolvedValue([]);
    mockPrisma.hintUnlock.findMany.mockResolvedValue([{ hintId: "h-1" }]);

    const res = await getChallenges(new Request("http://localhost:3000/api/challenges"));
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.challenges).toHaveLength(1);
    expect(body.challenges[0].flagHash).toBeUndefined();
    expect(body.challenges[0].solveCount).toBe(3);
    expect(body.challenges[0].hints[0]).toMatchObject({
      id: "h-1",
      unlocked: true,
      content: "Unlocked hint text",
    });
    expect(body.challenges[0].hints[1]).toMatchObject({
      id: "h-2",
      unlocked: false,
      content: null,
    });
  });

  it("POST /api/challenges/[slug]/submit rejects unauthenticated requests", async () => {
    mockGetSessionContext.mockResolvedValue(null);

    const req = new Request("http://localhost:3000/api/challenges/01-idor-receipt/submit", {
      method: "POST",
      headers: { "content-type": "application/json", host: "localhost:3000" },
      body: JSON.stringify({ flag: "CTF{test}" }),
    });

    const res = await submitFlag(req, { params: Promise.resolve({ slug: "01-idor-receipt" }) });
    expect(res.status).toBe(401);
  });

  it("POST /api/challenges/[slug]/submit enforces rate limit at 5 attempts per 60s", async () => {
    mockGetSessionContext.mockResolvedValue({
      sessionId: "sess-1",
      user: { id: "user-1", username: "player1", email: "p1@test.local", role: "PLAYER" },
    });
    mockPrisma.challenge.findFirst.mockResolvedValue({
      id: "ch-1",
      points: 100,
      flagHash: hashFlag("CTF{real_flag}"),
    });
    mockPrisma.submissionLog.count.mockResolvedValue(5);

    const req = new Request("http://localhost:3000/api/challenges/01-idor-receipt/submit", {
      method: "POST",
      headers: { "content-type": "application/json", host: "localhost:3000" },
      body: JSON.stringify({ flag: "CTF{real_flag}" }),
    });

    const res = await submitFlag(req, { params: Promise.resolve({ slug: "01-idor-receipt" }) });
    expect(res.status).toBe(429);
  });

  it("POST /api/challenges/[slug]/submit validates flag and records solve atomically", async () => {
    mockGetSessionContext.mockResolvedValue({
      sessionId: "sess-1",
      user: { id: "user-1", username: "player1", email: "p1@test.local", role: "PLAYER" },
    });
    mockPrisma.challenge.findFirst.mockResolvedValue({
      id: "ch-1",
      points: 100,
      flagHash: hashFlag("CTF{real_flag}"),
    });
    mockPrisma.submissionLog.count.mockResolvedValue(0);
    mockPrisma.solve.findUnique.mockResolvedValue(null);
    mockPrisma.$transaction.mockResolvedValue([{}, {}]);

    const req = new Request("http://localhost:3000/api/challenges/01-idor-receipt/submit", {
      method: "POST",
      headers: { "content-type": "application/json", host: "localhost:3000" },
      body: JSON.stringify({ flag: "CTF{real_flag}" }),
    });

    const res = await submitFlag(req, { params: Promise.resolve({ slug: "01-idor-receipt" }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ status: "correct", points: 100 });
    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it("POST /api/hints/[id]/unlock is idempotent when hint is already unlocked", async () => {
    mockGetSessionContext.mockResolvedValue({
      sessionId: "sess-1",
      user: { id: "user-1", username: "player1", email: "p1@test.local", role: "PLAYER" },
    });
    mockPrisma.hint.findFirst.mockResolvedValue({
      id: "h-1",
      order: 1,
      cost: 15,
      content: "Hint text",
      challengeId: "ch-1",
    });
    mockPrisma.hintUnlock.findUnique.mockResolvedValue({
      unlockedAt: new Date("2026-01-01T00:00:00Z"),
    });

    const req = new Request("http://localhost:3000/api/hints/h-1/unlock", {
      method: "POST",
      headers: { host: "localhost:3000" },
    });

    const res = await unlockHint(req, { params: Promise.resolve({ id: "h-1" }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("already_unlocked");
    expect(body.hint.content).toBe("Hint text");
    expect(mockPrisma.hintUnlock.create).not.toHaveBeenCalled();
  });
});
