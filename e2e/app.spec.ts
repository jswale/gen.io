import { test, expect } from "@playwright/test";

test("le shell de navigation est rendu avec les cinq entrées", async ({
  page,
}) => {
  await page.goto("/arbres");

  await expect(
    page.getByRole("navigation", { name: "Navigation principale" }),
  ).toBeVisible();

  for (const label of [
    "Arbres",
    "Recherche",
    "Sources",
    "Activité",
    "Paramètres",
  ]) {
    await expect(page.getByRole("link", { name: label })).toBeVisible();
  }

  await expect(page.getByRole("link", { name: "Arbres" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("créer un arbre le fait apparaître dans la liste", async ({ page }) => {
  await page.goto("/arbres");

  const name = `Arbre E2E ${Date.now()}`;
  await page.getByLabel("Nom de l'arbre").fill(name);
  await page.getByRole("button", { name: "Créer" }).click();

  await expect(page.getByText(name)).toBeVisible();
});

test("le lien vers la racine redirige vers la page Arbres", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveURL(/\/arbres$/);
});

test("le bascule de thème alterne clair/sombre et persiste", async ({
  page,
}) => {
  await page.goto("/arbres");

  const toggle = page.getByRole("button", { name: "Activer le thème sombre" });
  await expect(toggle).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  await toggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(
    page.getByRole("button", { name: "Activer le thème clair" }),
  ).toBeVisible();

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});