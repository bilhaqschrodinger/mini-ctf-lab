import Link from "next/link";

export default function ChallengesPage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <div className="mb-8 flex items-center justify-between border-b border-zinc-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Challenges</h1>
          <p className="text-sm text-zinc-600">
            Tahap 1 core API aktif di <code>/api/challenges</code> dan{" "}
            <code>/api/challenges/[slug]/submit</code>.
          </p>
        </div>
        <Link
          href="/scoreboard"
          className="rounded-md border border-zinc-900 px-3 py-1.5 text-sm font-medium"
        >
          Scoreboard
        </Link>
      </div>
      <p className="text-sm text-zinc-700">
        Halaman UI Neo-Brutalism penuh dapat dibangun pada tahap UI berikutnya.
      </p>
    </main>
  );
}
