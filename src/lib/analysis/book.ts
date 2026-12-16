/**
 * Petit livre d'ouvertures intégré (préfixes SAN, ligne principale simple).
 * Sert uniquement au critère "théorie" de la classification. Complété à l'étape 9 par la base ECO.
 */
const BOOK_LINES: string[] = [
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7",
  "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4",
  "e4 e5 Nf3 Nc6 d4 exd4 Nxd4",
  "e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4",
  "e4 e5 Nc3 Nf6 f4 d5",
  "e4 e5 f4 exf4 Nf3",
  "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6",
  "e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6",
  "e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7",
  "e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7",
  "e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7",
  "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5",
  "e4 c6 d4 d5 e5 Bf5 Nf3 e6",
  "e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6",
  "e4 Nf6 e5 Nd5 d4 d6 Nf3",
  "e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7",
  "e4 g6 d4 Bg7 Nc3 d6 Nf3",
  "d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7",
  "d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4",
  "d4 d5 c4 dxc4 Nf3 Nf6 e3 e6",
  "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O",
  "d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O",
  "d4 Nf6 c4 e6 Nf3 b6 g3 Bb7",
  "d4 f5 g3 Nf6 Bg2 e6 Nf3",
  "d4 Nf6 Nf3 e6 c4 b6",
  "c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5",
  "c4 c5 Nf3 Nf6 Nc3 Nc6 g3",
  "Nf3 d5 d4 Nf6 c4 e6",
  "Nf3 Nf6 c4 g6 Nc3 d5 d4 Bg7",
  "d4 d5 Nf3 Nf6 c4 e6",
];

const BOOK_PREFIXES = new Set<string>();
for (const line of BOOK_LINES) {
  const moves = line.split(" ");
  for (let i = 1; i <= moves.length; i++) BOOK_PREFIXES.add(moves.slice(0, i).join(" "));
}

/** true if the moves played so far (SAN) are still in the built-in opening book. */
export function isBookPosition(sanMoves: string[]): boolean {
  if (sanMoves.length === 0) return true;
  return BOOK_PREFIXES.has(sanMoves.join(" "));
}
