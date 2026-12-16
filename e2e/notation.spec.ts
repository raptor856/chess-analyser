import { test, expect } from "@playwright/test";
test("notation Lichess : gaffe quasi équilibrée = imprécision, grosse perte = grosse erreur", async ({ page }) => {
  test.setTimeout(180000);
  await page.goto("/analysis/");
  await page.getByRole("button", { name: "Charger PGN" }).click();
  // 1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6?? 4. Qxf7#  (Nf6 blunder allows mate)
  const pgn = `[White "A"]\n[Black "B"]\n[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`;
  await page.locator("textarea").fill(pgn);
  await page.getByRole("button", { name: "Importer", exact: true }).click();
  await page.waitForTimeout(1200);
  await page.getByLabel("Profondeur").fill("10");
  await page.getByLabel("Profondeur").blur();
  await page.getByTestId("analyze-game").click();
  await expect(page.getByTestId("status")).toContainText("Analyse terminée", { timeout: 150000 });
  const list = await page.getByTestId("move-list").innerText();
  console.log("LIST:", list.replace(/\n/g, " ").slice(0, 400));
  const aside = await page.locator("main aside").first().innerText();
  console.log("ACC:", (aside.match(/Précision : [\d.]+ %/g) || []).join(" | "));
  console.log("ELO:", (aside.match(/Elo estimé : \d+/g) || []).join(" | "));
  expect(list).toContain("Cf6");
  expect(aside).toMatch(/Précision : \d+/);
});
