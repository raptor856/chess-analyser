"use client";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex max-w-lg flex-col items-start gap-3 px-6 py-16">
      <h1 className="text-2xl font-bold">Une erreur est survenue</h1>
      <p className="text-sm text-[var(--fg2)]">{error.message || "Erreur inattendue."}</p>
      <div className="flex gap-2">
        <button onClick={reset} className="rounded-md bg-[var(--accent)] px-3 py-2 text-sm font-medium text-[#17191c]">Réessayer</button>
        <a href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`} className="rounded-md border border-[var(--border)] px-3 py-2 text-sm">Accueil</a>
      </div>
    </main>
  );
}
