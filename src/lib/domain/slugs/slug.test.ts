import { describe, expect, it } from "vitest";
import { slugify, uniqueSlug } from "./slug";

describe("slugify", () => {
  it("produit un slug lisible en minuscules", () => {
    expect(slugify("Famille Martin")).toBe("famille-martin");
  });

  it("supprime les accents et ligatures", () => {
    expect(slugify("Élodie Œillet")).toBe("elodie-oeillet");
  });

  it("remplace les espaces et la ponctuation par des tirets", () => {
    expect(slugify("Marie Jeanne de La Fontaine")).toBe(
      "marie-jeanne-de-la-fontaine",
    );
  });

  it("ne garde que des caractères alphanumériques et tirets", () => {
    expect(slugify("Jean-Baptiste (dit le Jeune)")).toBe(
      "jean-baptiste-dit-le-jeune",
    );
  });

  it("renvoie une chaîne vide si rien de récupérable", () => {
    expect(slugify("???")).toBe("");
  });
});

describe("uniqueSlug", () => {
  it("garde la base si elle est libre", async () => {
    const slug = await uniqueSlug("famille-martin", async () => false);
    expect(slug).toBe("famille-martin");
  });

  it("suffixe par -2, -3 si la base est prise", async () => {
    const taken = new Set(["famille-martin", "famille-martin-2"]);
    const slug = await uniqueSlug("famille-martin", async (s) => taken.has(s));
    expect(slug).toBe("famille-martin-3");
  });

  it("retombe sur 'element' si la base est vide", async () => {
    const slug = await uniqueSlug("", async () => false);
    expect(slug).toBe("element");
  });
});