import Link from "next/link";

export default function ScoreboardPage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <div className="mb-8 flex items-center justify-between border-b border-zinc-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Scoreboard</h1>
          <p className="text-sm text-zinc-600">
            Tahap 1 core API aktif di <code>/api/scoreboard</code>.
          </p>
        </div>
        <Link
          href="/challenges"
          className="rounded-md border border-zinc-900 px-3 py-1.5 text-sm font-medium"
        >
          Challenges
        </Link>
      </div>
      <p className="text-sm text-zinc-700">
        Peringkat dihitung dari total poin solve dikurangi total biaya hint
        yang dibuka, dengan tie-breaker waktu solve terakhir paling awal.
      </p>
    </main>
  );
}
