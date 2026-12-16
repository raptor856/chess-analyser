import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-16">
      <h1 className="text-3xl font-bold">Ultimate Chess Analyzer</h1>
      <p className="text-[var(--fg2)]">
        Plateforme d&apos;analyse d&apos;échecs propulsée par Stockfish.
      </p>
      <div className="flex gap-3">
        <Link href="/engine-test/" className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white">
          Test moteur
        </Link>
      </div>
    </main>
  );
}
