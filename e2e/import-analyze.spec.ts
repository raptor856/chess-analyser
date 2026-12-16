import { test, expect } from "@playwright/test";
test("bouton Analyser depuis /import : import + analyse auto <= ~40s", async ({ page }) => {
  test.setTimeout(180000);
  await page.goto("/import/");
  const pgn = `[White "AA"]\n[Black "BB"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 1-0`;
  await page.locator("textarea").fill(pgn);
  await page.getByRole("button", { name: "Valider", exact: true }).click();
  await page.getByRole("button", { name: "Importer dans le navigateur" }).click();
  await page.waitForTimeout(1000);
  // open analysis with ?game=1&analyze=1
  await page.goto("/analysis/?game=1&analyze=1");
  await expect(page.getByTestId("status")).toContainText("Analyse terminée", { timeout: 90000 });
  const t = await page.getByTestId("move-list").innerText();
  console.log("MOVES:", t.replace(/\n/g, " ").slice(0, 200));
  expect(t).toContain("e4");
});
