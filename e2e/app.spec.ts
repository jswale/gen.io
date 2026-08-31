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

test("créer un arbre puis une personne, visible dans l'arbre et sa fiche", async ({
  page,
}) => {
  await page.goto("/arbres");

  const treeName = `Famille E2E ${Date.now()}`;
  await page.getByLabel("Nom de l'arbre").fill(treeName);
  await page.getByRole("button", { name: "Créer" }).click();
  await expect(page.getByText(treeName)).toBeVisible();

  await page.getByRole("link", { name: new RegExp(treeName) }).click();
  await expect(page).toHaveURL(/\/arbres\/[^/]+$/);

  await page.getByLabel("Prénoms").fill("Marie Jeanne");
  await page.getByLabel("Nom de famille").fill("La Fontaine");
  await page.getByLabel("Particule (optionnel)").fill("de");
  await page.getByRole("button", { name: "Ajouter" }).click();

  const displayName = "Marie Jeanne de La Fontaine";
  await expect(page.getByText(displayName)).toBeVisible();

  await page.getByRole("link", { name: displayName }).click();
  await expect(page).toHaveURL(/\/personnes\/[^/]+$/);

  await expect(
    page.getByRole("heading", { name: displayName, level: 1 }),
  ).toBeVisible();
  await expect(page.getByText(treeName)).toBeVisible();
});

test("créer une famille recomposée (union, enfants, demi-fratrie)", async ({
  page,
}) => {
  await page.goto("/arbres");

  const treeName = `Famille recomposée E2E ${Date.now()}`;
  await page.getByLabel("Nom de l'arbre").fill(treeName);
  await page.getByRole("button", { name: "Créer" }).click();
  await expect(page.getByText(treeName)).toBeVisible();

  await page.getByRole("link", { name: new RegExp(treeName) }).click();
  await expect(page).toHaveURL(/\/arbres\/[^/]+$/);

  async function addPerson(given: string, surname: string) {
    await page.getByLabel("Prénoms").fill(given);
    await page.getByLabel("Nom de famille").fill(surname);
    await page.getByRole("button", { name: "Ajouter" }).click();
    await expect(
      page.getByTestId("person-list").getByText(`${given} ${surname}`),
    ).toBeVisible();
  }

  await addPerson("Jean", "Martin");
  await addPerson("Marie", "Durand");
  await addPerson("Paul", "Martin");
  await addPerson("Claire", "Leroy");

  async function addRelation() {
    await page.getByRole("button", { name: "Créer la relation" }).click();
    // attendre la réinitialisation du formulaire (selects vidés, bouton désactivé)
    await expect(
      page.getByRole("button", { name: "Créer la relation" }),
    ).toBeDisabled();
  }

  // union Jean ↔ Marie (l'union est le type par défaut)
  await page.getByLabel("Personne 1").selectOption({ label: "Jean Martin" });
  await page.getByLabel("Personne 2").selectOption({ label: "Marie Durand" });
  await addRelation();

  // Paul est enfant de Jean et Marie
  await page.getByLabel("Type de relation").selectOption("PARENT_CHILD");
  await page.getByLabel("Nom affiché").selectOption({ label: "Jean Martin" });
  await page.getByLabel("Non renseigné").selectOption({ label: "Paul Martin" });
  await addRelation();
  await page.getByLabel("Nom affiché").selectOption({ label: "Marie Durand" });
  await page.getByLabel("Non renseigné").selectOption({ label: "Paul Martin" });
  await addRelation();

  // Claire est enfant de Jean (autre union) → demi-fratrie de Paul
  await page.getByLabel("Nom affiché").selectOption({ label: "Jean Martin" });
  await page.getByLabel("Non renseigné").selectOption({ label: "Claire Leroy" });
  await addRelation();

  const familyView = page.getByTestId("family-view");
  await expect(familyView).toBeVisible();
  await expect(familyView.getByText("Jean Martin")).toBeVisible();
  await expect(familyView.getByText("Marie Durand")).toBeVisible();
  await expect(familyView.getByText("Paul Martin")).toBeVisible();
  await expect(familyView.getByText("Claire Leroy")).toBeVisible();
  await expect(familyView.getByText("Enfants")).toBeVisible();
  await expect(familyView.getByText("Demi-frères et sœurs")).toBeVisible();
});

test("saisir naissance, mariage et décès → chronologie sourcée", async ({
  page,
}) => {
  await page.goto("/arbres");

  const treeName = `Arbre dates E2E ${Date.now()}`;
  await page.getByLabel("Nom de l'arbre").fill(treeName);
  await page.getByRole("button", { name: "Créer" }).click();
  await expect(page.getByText(treeName)).toBeVisible();

  await page.getByRole("link", { name: new RegExp(treeName) }).click();
  await expect(page).toHaveURL(/\/arbres\/[^/]+$/);

  await page.getByLabel("Prénoms").fill("Auguste");
  await page.getByLabel("Nom de famille").fill("Renaud");
  await page.getByRole("button", { name: "Ajouter" }).click();
  await expect(
    page.getByTestId("person-list").getByText("Auguste Renaud"),
  ).toBeVisible();

  await page.getByTestId("person-list").getByText("Auguste Renaud").click();
  await expect(page).toHaveURL(/\/personnes\/[^/]+$/);

  async function addEvent(typeLabel: string, year: string, month?: string) {
    await page.getByLabel("Type d'événement").selectOption({ label: typeLabel });
    await page.getByLabel("Année").fill(year);
    if (month) {
      await page.getByLabel("Mois").selectOption({ label: month });
    }
    await page.getByRole("button", { name: "Ajouter" }).click();
    await expect(
      page.getByRole("button", { name: "Ajouter" }),
    ).toBeDisabled();
  }

  // naissance approximative vers 1800
  await page.getByLabel("Type d'événement").selectOption({ label: "Naissance" });
  await page.getByLabel("Année").fill("1800");
  await page.getByLabel("Approximative").check();
  await page.getByRole("button", { name: "Ajouter" }).click();
  await expect(
    page.getByRole("button", { name: "Ajouter" }),
  ).toBeDisabled();

  // mariage en juin 1820
  await addEvent("Mariage", "1820", "juin");

  // décès en 1850
  await addEvent("Décès", "1850");

  const timeline = page.getByTestId("timeline");
  await expect(timeline).toBeVisible();
  await expect(timeline.getByText("vers 1800")).toBeVisible();
  await expect(timeline.getByText("juin 1820")).toBeVisible();
  await expect(timeline.getByText("1850")).toBeVisible();

  // ordre chronologique : naissance puis mariage puis décès
  const order = await timeline.locator(".timeline-date").allTextContents();
  expect(order).toEqual(["vers 1800", "juin 1820", "1850"]);
});