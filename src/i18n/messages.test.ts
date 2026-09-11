import { describe, expect, it } from "vitest";
import { messages, dictionaries, getMessages } from "./messages";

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
    expect(messages.trees.create).toBe("Créer un arbre");
    expect(messages.trees.empty).toContain("Aucun arbre");
  });

  it("contient les libellés du compte", () => {
    expect(messages.account.title).toBe("Mon compte");
    expect(messages.account.displayName).toBe("Nom affiché");
    expect(messages.account.deleteSection).toBe("Supprimer mon compte");
    expect(messages.account.deleteConfirmBody).toContain("irréversible");
  });

  it("expose les dictionnaires par langue", () => {
    expect(Object.keys(dictionaries)).toEqual(["fr", "en"]);
    expect(getMessages("fr")).toBe(dictionaries.fr);
    expect(getMessages("en")).toBe(dictionaries.en);
  });

  it("fournit une traduction anglaise complète", () => {
    const en = getMessages("en");
    expect(en.nav.trees).toBe("Trees");
    expect(en.account.title).toBe("My account");
    expect(en.trees.empty).toContain("No trees");
    expect(en.sources.typeRegistry).toBe("Registry");
  });

  it("fournit des libellés identiques entre langues", () => {
    const keys = (m: typeof messages) => Object.keys(m).sort().join(",");
    expect(keys(getMessages("fr"))).toBe(keys(getMessages("en")));
  });
});