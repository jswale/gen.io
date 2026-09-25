import { describe, expect, it } from "vitest";
import { simplifyPlaceName } from "./simplify-name";

describe("simplifyPlaceName", () => {
  it("garde tel quel un nom déjà court", () => {
    expect(simplifyPlaceName("Gouvieux")).toBe("Gouvieux");
    expect(simplifyPlaceName("Le Havre, France")).toBe("Le Havre, France");
  });

  it("condense un nom normalisé complet en ville, pays", () => {
    expect(
      simplifyPlaceName(
        "Lyon, Métropole de Lyon, Rhône, Auvergne-Rhône-Alpes, France métropolitaine, France",
      ),
    ).toBe("Lyon, France");
    expect(simplifyPlaceName("Wingfield Castle, Suffolk, England")).toBe(
      "Wingfield Castle, England",
    );
  });
});
