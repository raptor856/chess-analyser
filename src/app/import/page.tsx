"use client";

import { useEffect, useRef, useState } from "react";
import { parsePgnText, type ParsedGame, type ImportIssue } from "@/lib/import/pgn";
import { deleteGame, listGames, saveGames } from "@/lib/import/store";
import type { StoredGame } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { formatSan } from "@/lib/chess/notation";

export default function ImportPage() {
  const [text, setText] = useState("");
  const [games, setGames] = useState<ParsedGame[]>([]);
  const [errors, setErrors] = useState<ImportIssue[]>([]);
  const [stored, setStored] = useState<StoredGame[]>([]);
  const [message, setMessage] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function refresh() {
    try { setStored(await listGames()); } catch { setStored([]); }
  }
  useEffect(() => { void refresh(); }, []);

  function validate() {
    const res = parsePgnText(text);
    setGames(res.games);
    setErrors(res.errors);
    setMessage(`${res.games.length} partie(s) valide(s), ${res.errors.length} erreur(s)`);
  }

  async function importAll() {
    if (games.length === 0) return;
    try {
      const ids = await saveGames(games.map((g) => ({
        pgn: g.pgn, white: g.white, black: g.black, result: g.result, date: g.date,
        event: g.event, eco: g.eco, opening: g.opening, source: "pgn" as const,
      })));
      setMessage(`${ids.length} partie(s) importée(s) dans IndexedDB`);
      await refresh();
    } catch (e) {
      setMessage(`Erreur de sauvegarde : ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-4 px-6 py-8">
      <h1 className="text-2xl font-bold">Importer PGN</h1>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={8}
        placeholder="Collez un ou plusieurs PGN ici…"
        className="w-full rounded-md border border-[var(--border)] bg-[var(--bg2)] p-2 font-mono text-sm"
      />
      <div className="flex flex-wrap gap-2">
        <input ref={fileRef} type="file" accept=".pgn,text/plain" className="hidden" onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) setText(await f.text());
        }} />
        <Button variant="secondary" onClick={() => fileRef.current?.click()}>Choisir un fichier .pgn</Button>
        <Button onClick={validate}>Valider</Button>
        <Button variant="secondary" disabled={games.length === 0} onClick={importAll}>Importer dans le navigateur</Button>
      </div>
      {message && <p className="text-sm" data-testid="message">{message}</p>}
      {errors.length > 0 && (
        <ul className="rounded-md border border-[var(--error)] p-3 text-sm text-[var(--error)]">
          {errors.map((e) => <li key={e.index}>Partie {e.index + 1} : {e.message}</li>)}
        </ul>
      )}
      {games.length > 0 && (
        <div className="flex flex-col gap-2">
          {games.map((g, i) => (
            <div key={i} className="rounded-md border border-[var(--border)] bg-[var(--panel)] p-3 text-sm">
              <div className="font-medium">{g.white ?? "?"} vs {g.black ?? "?"} · {g.result} · {g.moveCount} demi-coups</div>
              {g.warnings.length > 0 && <div className="text-[var(--imprecision)]">{g.warnings.join(" · ")}</div>}
            </div>
          ))}
        </div>
      )}
      <h2 className="mt-4 text-lg font-semibold">Parties enregistrées ({stored.length})</h2>
      {stored.map((g) => (
        <div key={g.id} className="flex items-center justify-between rounded-md border border-[var(--border)] p-2 text-sm">
          <span>{g.white ?? "?"} vs {g.black ?? "?"} · {g.result ?? "*"} · {formatSan("Nf3", "fr") === "Cf3" ? "OK" : ""}</span>
          <Button variant="destructive" size="sm" onClick={async () => { await deleteGame(g.id!); await refresh(); }}>Supprimer</Button>
        </div>
      ))}
    </main>
  );
}
