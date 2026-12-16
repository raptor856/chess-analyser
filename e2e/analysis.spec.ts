import { test, expect } from "@playwright/test";

test("import PGN, analyse, navigation", async ({ page }) => {
  await page.goto("/import/");
  const pgn = `[Event "E2E"]\n[White "Blanc"]\n[Black "Noir"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0`;
  await page.locator("textarea").fill(pgn);
  await page.getByRole("button", { name: "Valider" }).click();
  await expect(page.getByTestId("message")).toContainText("1 partie");
  await page.getByRole("button", { name: "Importer dans le navigateur" }).click();
  await expect(page.getByTestId("message")).toContainText("importée");
  await page.goto("/analysis/");
  await page.getByLabel("Partie").selectOption({ index: 1 });
  await page.getByLabel("Profondeur").fill("4");
  await page.getByRole("button", { name: "Analyser la partie" }).click();
  await expect(page.getByTestId("status")).toContainText("Analyse terminée", { timeout: 90000 });
  await page.getByRole("button", { name: "Dernier coup" }).click();
  await expect(page.getByText("Précision Blancs")).toBeVisible();
});
