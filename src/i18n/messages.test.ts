import { describe, expect, it } from "vitest";
import { messages } from "./messages";

describe("messages i18n", () => {
  it("expose les libellés de navigation en français", () => {
    expect(messages.nav.trees).toBe("Arbres");
    expect(messages.nav.search).toBe("Recherche");
    expect(messages.nav.sources).toBe("Sources");
    expect(messages.nav.activity).toBe("Activité");
    expect(messages.nav.settings).toBe("Paramètres");
  });

  it("contient les libellés de la page arbres", () => {
    expect(messages.trees.title).toBe("Mes arbres");
    expect(messages.trees.submit).toBe("Créer");
    expect(messages.trees.empty).toContain("Aucun arbre");
  });
});