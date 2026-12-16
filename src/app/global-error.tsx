"use client";

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="fr"><body style={{ background: "#17191c", color: "#f3f4f6", fontFamily: "system-ui", padding: 24 }}>
      <h1 style={{ fontSize: 22, fontWeight: 700 }}>Une erreur est survenue</h1>
      <p style={{ fontSize: 14, opacity: 0.8 }}>{error.message || "Erreur inattendue."}</p>
      <a href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`} style={{ color: "#baca44" }}>Retour à l&apos;accueil</a>
    </body></html>
  );
}
