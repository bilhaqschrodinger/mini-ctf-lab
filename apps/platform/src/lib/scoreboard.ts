export interface ScoreboardUserInput {
  id: string;
  username: string;
  solves: Array<{
    solvedAt: Date;
    challenge: {
      points: number;
    };
  }>;
  hintUnlocks: Array<{
    hint: {
      cost: number;
    };
  }>;
}

export interface ScoreboardEntry {
  rank: number;
  userId: string;
  username: string;
  score: number;
  solvePoints: number;
  hintPenalty: number;
  solveCount: number;
  lastSolvedAt: string | null;
}

export function computeScoreboard(
  users: ScoreboardUserInput[]
): ScoreboardEntry[] {
  const rows = users.map((user) => {
    const solvePoints = user.solves.reduce(
      (sum, solve) => sum + solve.challenge.points,
      0
    );
    const hintPenalty = user.hintUnlocks.reduce(
      (sum, unlock) => sum + unlock.hint.cost,
      0
    );
    const score = solvePoints - hintPenalty;

    let maxSolvedAtMs: number | null = null;
    for (const solve of user.solves) {
      const ms = solve.solvedAt.getTime();
      if (maxSolvedAtMs === null || ms > maxSolvedAtMs) {
        maxSolvedAtMs = ms;
      }
    }

    return {
      userId: user.id,
      username: user.username,
      score,
      solvePoints,
      hintPenalty,
      solveCount: user.solves.length,
      maxSolvedAtMs,
    };
  });

  rows.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }

    // Tie-breaker: earliest MAX(solvedAt) ranks higher
    if (a.maxSolvedAtMs !== null && b.maxSolvedAtMs !== null) {
      if (a.maxSolvedAtMs !== b.maxSolvedAtMs) {
        return a.maxSolvedAtMs - b.maxSolvedAtMs;
      }
    } else if (a.maxSolvedAtMs !== null) {
      return -1;
    } else if (b.maxSolvedAtMs !== null) {
      return 1;
    }

    return a.username.localeCompare(b.username);
  });

  return rows.map((row, index) => ({
    rank: index + 1,
    userId: row.userId,
    username: row.username,
    score: row.score,
    solvePoints: row.solvePoints,
    hintPenalty: row.hintPenalty,
    solveCount: row.solveCount,
    lastSolvedAt:
      row.maxSolvedAtMs !== null
        ? new Date(row.maxSolvedAtMs).toISOString()
        : null,
  }));
}
