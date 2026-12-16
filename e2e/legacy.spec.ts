import { test, expect } from "@playwright/test";
test("ancienne analyse sans whiteSummary n'crashe pas /import", async ({ page }) => {
  await page.goto("/import/");
  await page.waitForTimeout(800);
  // inject a legacy game with analysis missing whiteSummary/blackSummary
  await page.evaluate(async () => {
    const req = indexedDB.open("ultimate-chess-analyzer");
    await new Promise<void>((resolve, reject) => { req.onsuccess = () => resolve(); req.onerror = () => reject(req.error); });
    const db = req.result;
    const tx = db.transaction("games", "readwrite");
    tx.objectStore("games").add({
      pgn: '[White "Old"]\n[Black "Legacy"]\n[Result "1-0"]\n\n1. e4 e5 1-0',
      white: "Old", black: "Legacy", result: "1-0", source: "pgn", createdAt: Date.now(),
      analysis: { moves: [{ color: "w", category: "blunder", san: "e4", ply: 1, moveNumber: 1, uci: "e2e4", fenBefore: "", fenAfter: "", evalBefore: { type: "cp", value: 0 }, evalAfter: { type: "cp", value: -300 }, bestMove: null, pv: [], alternatives: [], loss: 300, depth: 5, nodes: 0, nps: 0, timeMs: 0, accuracy: 20, notes: [], explanation: { san: "e4", bestMove: null, bestSan: null, evalAfter: { type: "cp", value: -300 }, category: "blunder", categoryLabel: "Grosse erreur", why: [], positives: [], negatives: [], bestAlternative: null, pv: [], pvSan: [], strategic: "", strategicLines: [], motifs: [], fallback: true } }], whiteAccuracy: 20, blackAccuracy: 90, params: { depth: 5 } },
    });
    await new Promise<void>((resolve) => { tx.oncomplete = () => resolve(); });
    db.close();
  });
  await page.reload();
  await page.waitForTimeout(1200);
  const body = await page.locator("body").innerText();
  console.log("BODY START:", body.slice(0, 120).replace(/\n/g, " "));
  expect(body).not.toContain("Une erreur est survenue");
  expect(body).toContain("Comparer deux parties");
});
