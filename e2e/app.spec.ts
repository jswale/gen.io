import { test, expect } from "@playwright/test";

let accountCounter = 0;

async function login(page: import("@playwright/test").Page) {
  const email = `e2e-${Date.now()}-${accountCounter++}-${Math.random()
    .toString(36)
    .slice(2, 8)}@example.com`;
  const password = "motdepasse-123";

  await page.goto("/login");
  await page.getByRole("button", { name: /Inscrivez-vous/ }).click();
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Créer le compte" }).click();
  // la redirection peut prendre un instant après la pose du cookie
  await page.waitForURL(/\/trees/, { timeout: 10000 });
  return { email, password };
}

async function createTree(page: import("@playwright/test").Page) {
  const name = `Arbre E2E ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  await page.goto("/trees");
  await page.getByLabel("Nom de l'arbre").fill(name);
  await page.getByRole("button", { name: "Créer" }).click();
  // le lien n'apparaît qu'après le refresh : garantit la fin de la création
  await expect(page.getByRole("link", { name: new RegExp(name) })).toBeVisible();
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page).toHaveURL(/\/trees\/[^/]+$/);
  return name;
}

test("le shell de navigation est rendu avec les cinq entrées", async ({
  page,
}) => {
  await login(page);
  await page.goto("/trees");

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
    await expect(page.getByRole("link", { name: label, exact: true })).toBeVisible();
  }

  await expect(page.getByRole("link", { name: "Arbres" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("créer un arbre le fait apparaître dans la liste", async ({ page }) => {
  await login(page);
  await page.goto("/trees");

  const name = `Arbre E2E ${Date.now()}`;
  await page.getByLabel("Nom de l'arbre").fill(name);
  await page.getByRole("button", { name: "Créer" }).click();

  await expect(page.getByRole("link", { name: new RegExp(name) })).toBeVisible();
});

test("le lien vers la racine redirige vers la page Arbres", async ({ page }) => {
  await login(page);
  await page.goto("/");

  await expect(page).toHaveURL(/\/trees$/);
});

test("le bascule de thème alterne clair/sombre et persiste", async ({
  page,
}) => {
  await login(page);
  await page.goto("/trees");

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

test("créer un arbre puis une personne, visible dans l'arbre et sa fiche", async ({
  page,
}) => {
  await login(page);
  const treeName = await createTree(page);

  await page.getByLabel("Prénoms").fill("Marie Jeanne");
  await page.getByLabel("Nom de famille").fill("La Fontaine");
  await page.getByLabel("Particule (optionnel)").fill("de");
  await page.getByRole("button", { name: "Ajouter" }).click();

  const displayName = "Marie Jeanne de La Fontaine";
  await expect(page.getByText(displayName)).toBeVisible();

  await page.getByRole("link", { name: displayName }).click();
  await expect(page).toHaveURL(/\/people\/[^/]+$/);

  await expect(
    page.getByRole("heading", { name: displayName, level: 1 }),
  ).toBeVisible();
  await expect(page.getByText(treeName)).toBeVisible();
});

test("conserver deux assertions contradictoires avec leur confiance", async ({
  page,
}) => {
  await login(page);
  await createTree(page);

  await page.getByLabel("Prénoms").fill("Henri");
  await page.getByLabel("Nom de famille").fill("Vidal");
  await page.getByRole("button", { name: "Ajouter" }).click();
  await expect(
    page.getByTestId("person-list").getByText("Henri Vidal"),
  ).toBeVisible();

  await page.getByTestId("person-list").getByText("Henri Vidal").click();
  await expect(page).toHaveURL(/\/people\/[^/]+$/);

  // source 1 : registre
  await page.getByLabel("Titre").fill("Registre paroissial de Lyon");
  await page.getByRole("button", { name: "Créer la source" }).click();
  await expect(
    page.getByRole("button", { name: "Créer la source" }),
  ).toBeDisabled();

  // assertion 1 : basse confiance
  await page.getByLabel("Valeur").fill("vers 1800");
  await page.getByLabel("Source").selectOption({ label: "Registre paroissial de Lyon" });
  await page.getByLabel("Confiance").selectOption("LOW");
  await page.getByRole("button", { name: "Ajouter l'assertion" }).click();
  await expect(
    page.getByRole("button", { name: "Ajouter l'assertion" }),
  ).toBeDisabled();

  // source 2 : acte de baptême
  await page.getByLabel("Titre").fill("Acte de baptême de la cathédrale");
  await page.getByRole("button", { name: "Créer la source" }).click();
  await expect(
    page.getByRole("button", { name: "Créer la source" }),
  ).toBeDisabled();

  // assertion 2 : haute confiance, valeur contradictoire
  await page.getByLabel("Valeur").fill("3 mars 1800");
  await page.getByLabel("Source").selectOption({
    label: "Acte de baptême de la cathédrale",
  });
  await page.getByLabel("Confiance").selectOption("HIGH");
  await page.getByRole("button", { name: "Ajouter l'assertion" }).click();
  await expect(
    page.getByRole("button", { name: "Ajouter l'assertion" }),
  ).toBeDisabled();

  const assertions = page.getByTestId("assertion-list");
  await expect(assertions).toBeVisible();

  // les deux valeurs contradictoires sont conservées
  await expect(assertions.getByText("vers 1800")).toBeVisible();
  await expect(assertions.getByText("3 mars 1800")).toBeVisible();

  // badges de confiance : basse et fiable
  await expect(assertions.getByText("Basse confiance")).toBeVisible();
  await expect(assertions.getByText("Fiable")).toBeVisible();

  // badge de contradiction + les deux sources
  await expect(assertions.getByText("Contradiction")).toBeVisible();
  await expect(assertions.getByText("Registre paroissial de Lyon")).toBeVisible();
  await expect(
    assertions.getByText("Acte de baptême de la cathédrale"),
  ).toBeVisible();
});

test("retrouver une personne via la recherche avec une orthographe différente", async ({
  page,
}) => {
  await login(page);
  await createTree(page);

  await page.getByLabel("Prénoms").fill("Marie Jeanne");
  await page.getByLabel("Nom de famille").fill("de La Fontaine");
  await page.getByRole("button", { name: "Ajouter" }).click();
  await expect(
    page.getByTestId("person-list").getByText("Marie Jeanne de La Fontaine"),
  ).toBeVisible();

  await page.getByRole("link", { name: "Recherche" }).click();
  await expect(page).toHaveURL(/\/search$/);

  await page.getByLabel("Recherche").fill("fontaine");
  await page.getByRole("button", { name: "Rechercher" }).click();

  const results = page.getByTestId("search-results");
  await expect(results).toBeVisible();
  await expect(results.getByText("Marie Jeanne de La Fontaine")).toBeVisible();
});

test("importer un GEDCOM puis l'annuler (rollback)", async ({ page }) => {
  await login(page);
  await createTree(page);

  const panel = page.getByTestId("import-export-panel");
  await expect(panel).toBeVisible();

  const gedcom =
    "0 HEAD\n0 @I1@ INDI\n1 NAME Antoine /Blanc/\n0 @I2@ INDI\n1 NAME Élise /Noir/";
  await page
    .getByLabel("Contenu GEDCOM ou JSON")
    .fill(gedcom);
  await page.getByRole("button", { name: "Prévisualiser" }).click();

  const preview = page.getByTestId("import-preview");
  await expect(preview).toBeVisible();
  await expect(preview.getByText("Antoine Blanc")).toBeVisible();

  await page.getByRole("button", { name: "Confirmer l'import" }).click();

  // le message d'import réussi confirme que la création a abouti
  await expect(page.getByTestId("import-created")).toBeVisible();
  const rollbackButton = page.getByTestId("rollback-import");
  await expect(rollbackButton).toBeVisible();

  // les personnes apparaissent dans l'arbre
  await expect(
    page.getByTestId("person-list").getByText("Antoine Blanc"),
  ).toBeVisible();

  // rollback
  await rollbackButton.click();
  await expect(
    page.getByTestId("person-list").getByText("Antoine Blanc"),
  ).toHaveCount(0);
});

test("commenter une personne sans altérer les faits", async ({ page }) => {
  await login(page);
  await createTree(page);

  await expect(page.getByLabel("Prénoms")).toHaveValue("");
  await page.getByLabel("Prénoms").fill("Lucie");
  await page.getByLabel("Nom de famille").fill("Morel");
  await page.getByRole("button", { name: "Ajouter" }).click();
  await expect(
    page.getByTestId("person-list").getByText("Lucie Morel"),
  ).toBeVisible();

  await page.getByTestId("person-list").getByText("Lucie Morel").click();
  await expect(page).toHaveURL(/\/people\/[^/]+$/);

  const comments = page.getByTestId("comment-section");
  await expect(comments).toBeVisible();

  await page
    .getByLabel("Ajouter un commentaire")
    .fill("Vérifier dans les archives municipales.");
  await page.getByRole("button", { name: "Commenter" }).click();

  await expect(
    comments.getByText("Vérifier dans les archives municipales."),
  ).toBeVisible();
});