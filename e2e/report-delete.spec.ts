import { test, expect } from "@playwright/test";

test("report page works and import deletion works", async ({ page }) => {
  test.setTimeout(60000);
  await page.goto("/report/");
  await expect(page.getByRole("heading", { name: "Rapport" })).toBeVisible();

  await page.goto("/import/");
  const pgn = `[Event "D"]\n[White "P1"]\n[Black "P2"]\n[Result "1-0"]\n\n1. e4 e5 1-0\n\n[Event "D2"]\n[White "P3"]\n[Black "P4"]\n[Result "0-1"]\n\n1. d4 d5 0-1`;
  await page.locator("textarea").fill(pgn);
  await page.getByRole("button", { name: "Valider", exact: true }).click();
  await expect(page.getByTestId("message")).toContainText("2 partie");
  await page.getByRole("button", { name: "Importer dans le navigateur" }).click();
  await expect(page.getByTestId("message")).toContainText("importée");
  await expect(page.getByText("P1 vs P2", { exact: true })).toBeVisible();
  await page.getByLabel("Sélectionner P1 vs P2").check();
  await page.getByRole("button", { name: /Supprimer la sélection/ }).click();
  await expect(page.getByText("P1 vs P2", { exact: true })).toHaveCount(0);
  await expect(page.getByText("P3 vs P4", { exact: true })).toBeVisible();
});
