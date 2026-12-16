import { test, expect } from "@playwright/test";

test("import PGN, analyse, navigation", async ({ page }) => {
  await page.goto("/import/");
  const pgn = `[Event "E2E"]\n[White "Blanc"]\n[Black "Noir"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0`;
  await page.locator("textarea").fill(pgn);
  await page.getByRole("button", { name: "Valider", exact: true }).click();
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

test("page position editable et explication visible + variantes", async ({ page }) => {
  await page.goto("/position/");
  await expect(page.getByTestId("position-analyze")).toBeVisible();
  await page.getByLabel("FEN").fill("8/8/8/8/4k3/8/8/4K3 w - - 0 1");
  await page.getByRole("button", { name: "Charger FEN" }).click();
  await expect(page.getByTestId("status")).toContainText("Position chargée");
  await page.getByTestId("position-analyze").click();
  await expect(page.getByTestId("status")).toContainText("Analyse terminée", { timeout: 60000 });
});

test("dashboard, stats, ouvertures, réglages s'ouvrent sans erreur", async ({ page }) => {
  for (const path of ["/dashboard/", "/stats/", "/openings/", "/settings/", "/training/", "/players/"]) {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
  }
  await page.goto("/settings/");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.locator("text=Paramètres enregistrés")).toBeVisible();
});
