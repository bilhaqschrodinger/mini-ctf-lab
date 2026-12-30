import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, "..");
const PORT = Number(process.env.E2E_PORT ?? 3099);
const BASE = `http://127.0.0.1:${PORT}`;

const require = createRequire(path.join(APP_DIR, "package.json"));
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

function extractCookie(res) {
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) return "";
  return setCookie.split(";")[0];
}

async function waitForServer(timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/api/scoreboard`);
      if (res.ok) return;
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("Next.js server did not become ready in time");
}

async function cleanup() {
  await prisma.user.deleteMany({
    where: { username: { in: ["smoke_alice", "smoke_bob"] } },
  });
}

function stopServer(server) {
  if (!server || server.killed) return;
  if (process.platform === "win32" && server.pid) {
    spawn("taskkill", ["/pid", String(server.pid), "/T", "/F"], {
      stdio: "ignore",
    });
  } else {
    server.kill("SIGTERM");
  }
}

async function run() {
  await cleanup();

  const nextBin = path.join(
    APP_DIR,
    "node_modules",
    "next",
    "dist",
    "bin",
    "next"
  );
  const server = spawn(
    process.execPath,
    [nextBin, "start", "-H", "127.0.0.1", "-p", String(PORT)],
    {
      cwd: APP_DIR,
      stdio: ["ignore", "ignore", "pipe"],
    }
  );

  try {
    await waitForServer();

    // 1. Guest GET /api/challenges
    const guestChRes = await fetch(`${BASE}/api/challenges`);
    assert.equal(guestChRes.status, 200);
    assert.equal(guestChRes.headers.get("x-content-type-options"), "nosniff");
    assert.equal(guestChRes.headers.get("x-frame-options"), "DENY");
    const guestCh = await guestChRes.json();
    assert.equal(guestCh.challenges.length, 4);
    for (const c of guestCh.challenges) {
      assert.equal(c.flagHash, undefined);
      assert.equal(c.solved, false);
      for (const h of c.hints) {
        assert.equal(h.unlocked, false);
        assert.equal(h.content, null);
      }
    }
    const idor = guestCh.challenges.find((c) => c.slug === "01-idor-receipt");
    assert.ok(idor);
    const hint1Id = idor.hints[0].id;

    // 2. Unauthenticated submit rejected (401)
    const unauthSubmit = await fetch(
      `${BASE}/api/challenges/01-idor-receipt/submit`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          flag:
            process.env.SEED_FLAG_IDOR ??
            "CTF{idor_receipt_broken_object_level_auth}",
        }),
      }
    );
    assert.equal(unauthSubmit.status, 401);

    // 3. Register two synthetic players
    const regAlice = await fetch(`${BASE}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        username: "smoke_alice",
        email: "smoke_alice@test.local",
        password: "SyntheticPassword123!",
      }),
    });
    assert.equal(regAlice.status, 201);
    const aliceSetCookie = regAlice.headers.get("set-cookie") ?? "";
    assert.match(aliceSetCookie, /HttpOnly/i);
    assert.match(aliceSetCookie, /SameSite=Lax/i);
    const aliceCookie = extractCookie(regAlice);
    const aliceBody = await regAlice.json();
    assert.equal(aliceBody.user.passwordHash, undefined);

    const regBob = await fetch(`${BASE}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        username: "smoke_bob",
        email: "smoke_bob@test.local",
        password: "SyntheticPassword456!",
      }),
    });
    assert.equal(regBob.status, 201);
    const bobCookie = extractCookie(regBob);

    // 4. GET /api/auth/me works for Alice
    const meRes = await fetch(`${BASE}/api/auth/me`, {
      headers: { cookie: aliceCookie },
    });
    assert.equal(meRes.status, 200);
    assert.equal((await meRes.json()).user.username, "smoke_alice");

    // 5. Cross-origin CSRF rejected (403)
    const csrfRes = await fetch(
      `${BASE}/api/challenges/01-idor-receipt/submit`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: aliceCookie,
          origin: "https://evil.example",
        },
        body: JSON.stringify({
          flag:
            process.env.SEED_FLAG_IDOR ??
            "CTF{idor_receipt_broken_object_level_auth}",
        }),
      }
    );
    assert.equal(csrfRes.status, 403);

    // 6. Unlock hint (idempotent) + verify Bob cannot see Alice's unlocked hint
    const unlock1 = await fetch(`${BASE}/api/hints/${hint1Id}/unlock`, {
      method: "POST",
      headers: { cookie: aliceCookie },
    });
    assert.equal(unlock1.status, 200);
    const unlock1Body = await unlock1.json();
    assert.equal(unlock1Body.status, "unlocked");
    assert.ok(
      typeof unlock1Body.hint.content === "string" &&
        unlock1Body.hint.content.length > 0
    );

    const unlock2 = await fetch(`${BASE}/api/hints/${hint1Id}/unlock`, {
      method: "POST",
      headers: { cookie: aliceCookie },
    });
    assert.equal(unlock2.status, 200);
    assert.equal((await unlock2.json()).status, "already_unlocked");

    const bobChRes = await fetch(`${BASE}/api/challenges`, {
      headers: { cookie: bobCookie },
    });
    const bobIdor = (await bobChRes.json()).challenges.find(
      (c) => c.slug === "01-idor-receipt"
    );
    assert.equal(bobIdor.hints[0].unlocked, false);
    assert.equal(bobIdor.hints[0].content, null);

    // 7. Wrong flag -> 400; Correct flag -> 200 (+100); Duplicate -> 200 already_solved
    const wrongRes = await fetch(
      `${BASE}/api/challenges/01-idor-receipt/submit`,
      {
        method: "POST",
        headers: { "content-type": "application/json", cookie: aliceCookie },
        body: JSON.stringify({ flag: "CTF{wrong_flag}" }),
      }
    );
    assert.equal(wrongRes.status, 400);

    const rightFlag =
      process.env.SEED_FLAG_IDOR ??
      "CTF{idor_receipt_broken_object_level_auth}";

    const rightRes = await fetch(
      `${BASE}/api/challenges/01-idor-receipt/submit`,
      {
        method: "POST",
        headers: { "content-type": "application/json", cookie: aliceCookie },
        body: JSON.stringify({ flag: rightFlag }),
      }
    );
    assert.equal(rightRes.status, 200);
    assert.equal((await rightRes.json()).status, "correct");

    const dupRes = await fetch(
      `${BASE}/api/challenges/01-idor-receipt/submit`,
      {
        method: "POST",
        headers: { "content-type": "application/json", cookie: aliceCookie },
        body: JSON.stringify({ flag: rightFlag }),
      }
    );
    assert.equal(dupRes.status, 200);
    assert.equal((await dupRes.json()).status, "already_solved");

    // 8. Scoreboard reflects 100 - 15 = 85 for Alice, 0 for Bob
    const boardRes = await fetch(`${BASE}/api/scoreboard`);
    assert.equal(boardRes.status, 200);
    const board = (await boardRes.json()).scoreboard;
    const aliceRow = board.find((r) => r.username === "smoke_alice");
    const bobRow = board.find((r) => r.username === "smoke_bob");
    assert.equal(aliceRow.score, 85);
    assert.equal(aliceRow.solvePoints, 100);
    assert.equal(aliceRow.hintPenalty, 15);
    assert.equal(aliceRow.rank, 1);
    assert.equal(bobRow.score, 0);

    // 9. Logout revokes session in DB; reusing old cookie returns 401
    const logoutRes = await fetch(`${BASE}/api/auth/logout`, {
      method: "POST",
      headers: { cookie: aliceCookie },
    });
    assert.equal(logoutRes.status, 200);

    const revokedMeRes = await fetch(`${BASE}/api/auth/me`, {
      headers: { cookie: aliceCookie },
    });
    assert.equal(revokedMeRes.status, 401);

    console.log("ALL_E2E_CHECKS_PASSED");
  } finally {
    stopServer(server);
    await cleanup();
    await prisma.$disconnect();
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("E2E_FAILED:", err);
    process.exit(1);
  });
