import { describe, expect, it } from "vitest";
import { computeScoreboard } from "@/lib/scoreboard";

describe("scoreboard calculation", () => {
  it("computes SUM(solve.points) - SUM(hintUnlock.cost) and tie-breaks by earliest MAX(solvedAt)", () => {
    const board = computeScoreboard([
      {
        id: "u1",
        username: "bob",
        solves: [
          {
            solvedAt: new Date("2026-01-01T10:05:00Z"),
            challenge: { points: 200 },
          },
        ],
        hintUnlocks: [{ hint: { cost: 25 } }],
      },
      {
        id: "u2",
        username: "alice",
        solves: [
          {
            solvedAt: new Date("2026-01-01T10:01:00Z"),
            challenge: { points: 100 },
          },
          {
            solvedAt: new Date("2026-01-01T10:02:00Z"),
            challenge: { points: 100 },
          },
        ],
        hintUnlocks: [{ hint: { cost: 25 } }],
      },
      {
        id: "u3",
        username: "charlie",
        solves: [
          {
            solvedAt: new Date("2026-01-01T10:10:00Z"),
            challenge: { points: 250 },
          },
        ],
        hintUnlocks: [],
      },
      {
        id: "u4",
        username: "newbie",
        solves: [],
        hintUnlocks: [],
      },
    ]);

    expect(board.map((r) => ({ rank: r.rank, username: r.username, score: r.score }))).toEqual([
      { rank: 1, username: "charlie", score: 250 },
      { rank: 2, username: "alice", score: 175 }, // earlier MAX(solvedAt) than bob
      { rank: 3, username: "bob", score: 175 },
      { rank: 4, username: "newbie", score: 0 },
    ]);

    expect(board[1].lastSolvedAt).toBe("2026-01-01T10:02:00.000Z");
    expect(board[3].lastSolvedAt).toBeNull();
  });
});
