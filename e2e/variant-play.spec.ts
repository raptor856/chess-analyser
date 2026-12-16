import { test, expect } from "@playwright/test";
test("variantes cliquées se jouent sur l'échiquier", async ({ page }) => {
  test.setTimeout(120000);
  await page.goto("/analysis/");
  await page.getByRole("button", { name: "Charger PGN" }).click();
  const pgn = `[Event "T"]\n[White "A"]\n[Black "B"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0`;
  await page.locator("textarea").fill(pgn);
  await page.getByRole("button", { name: "Importer", exact: true }).click();
  await page.waitForTimeout(1200);
  await page.getByLabel("Profondeur").fill("6");
  await page.getByTestId("analyze-game").click();
  await expect(page.getByTestId("status")).toContainText("Analyse terminée", { timeout: 120000 });
  await page.getByTestId("move-3").click();
  await page.waitForTimeout(1500);
  // click first engine line to explore variant and play it
  const lineBtn = page.getByTestId("engine-info").locator("button").nth(0);
  if (await lineBtn.count()) {
    await lineBtn.click();
    await page.waitForTimeout(2000);
    const cur = await page.getByTestId("current-move").innerText();
    console.log("CURRENT AFTER VARIANT:", cur);
    expect(cur).toMatch(/Variante/);
  }
});
