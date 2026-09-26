import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { GET } from "@/app/api/v1/search/route";
import {
  createTestTree,
  createTestUser,
} from "@/test/auth-helper";

let token = "";
let userId = "";

function search(q: string, extra = ""): NextRequest {
  return new NextRequest(
    `http://localhost/api/v1/search?q=${encodeURIComponent(q)}${extra}`,
    { headers: { Cookie: `genio_session=${token}` } },
  );
}

describe("API v1 — recherche", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
  });

  afterEach(async () => {
    await prisma.assertion.deleteMany();
    await prisma.eventParticipation.deleteMany();
    await prisma.event.deleteMany();
    await prisma.source.deleteMany();
    await prisma.membership.deleteMany();
    await prisma.person.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  it("renvoie les années de naissance et de décès des personnes trouvées", async () => {
    const tree = await createTestTree(userId);
    const person = await prisma.person.create({
      data: {
        name: { givenNames: ["Élodie"], surnameParts: ["Dupont"], displayForm: "Élodie Dupont", normalized: "elodie dupont" },
        slug: `elodie-dupont-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });
    for (const [type, year] of [["BIRTH", 1900], ["DEATH", 1980]] as const) {
      await prisma.event.create({
        data: {
          treeId: tree.id,
          type,
          date: { start: { year } },
          participations: { create: [{ personId: person.id, role: "PRIMARY" }] },
        },
      });
    }

    const body = await (await GET(search("Dupont"))).json();
    expect(body.results[0]).toMatchObject({ birthYear: 1900, deathYear: 1980 });
  });

  it("retrouve une personne par un nom orthographié différemment", async () => {
    const tree = await createTestTree(userId);
    await prisma.person.create({
      data: {
        name: {
          givenNames: ["Élodie"],
          surnameParts: ["Dupont"],
          displayForm: "Élodie Dupont",
          normalized: "elodie dupont",
        },
        slug: `elodie-dupont-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });

    const response = await GET(search("elodie dupont"));
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      results: { type: string; name: string }[];
    };
    expect(body.results).toHaveLength(1);
    expect(body.results[0].name).toBe("Élodie Dupont");
  });

  it("ne cherche que dans les arbres dont on est membre", async () => {
    const other = await createTestUser();
    await createTestTree(other.user.id);

    const response = await GET(search("martin"));
    const body = (await response.json()) as { results: unknown[] };
    expect(body.results).toHaveLength(0);
  });

  it("inclut les arbres publics dont on n'est pas membre", async () => {
    const other = await createTestUser();
    const publicTree = await prisma.tree.create({
      data: {
        name: "Arbre public",
        slug: `arbre-public-${Date.now()}`,
        visibility: "PUBLIC",
        treeMembers: { create: [{ userId: other.user.id, role: "OWNER" }] },
      },
    });
    await prisma.person.create({
      data: {
        name: {
          givenNames: ["Claire"],
          surnameParts: ["Bernard"],
          displayForm: "Claire Bernard",
          normalized: "claire bernard",
        },
        slug: `claire-bernard-${Date.now()}`,
        memberships: { create: [{ treeId: publicTree.id }] },
      },
    });

    const response = await GET(search("claire bernard"));
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      results: { type: string; name: string }[];
    };
    expect(body.results).toHaveLength(1);
    expect(body.results[0].name).toBe("Claire Bernard");
  });

  it("exclut un arbre privé dont on n'est pas membre", async () => {
    const other = await createTestUser();
    const privateTree = await createTestTree(other.user.id);
    await prisma.person.create({
      data: {
        name: {
          givenNames: ["Victor"],
          surnameParts: ["Hugo"],
          displayForm: "Victor Hugo",
          normalized: "victor hugo",
        },
        slug: `victor-hugo-${Date.now()}`,
        memberships: { create: [{ treeId: privateTree.id }] },
      },
    });

    const response = await GET(search("victor hugo"));
    const body = (await response.json()) as { results: unknown[] };
    expect(body.results).toHaveLength(0);
  });

  it("filtre par arbre (treeId)", async () => {
    const tree = await createTestTree(userId);
    await prisma.person.create({
      data: {
        name: {
          givenNames: ["Jean"],
          surnameParts: ["Martin"],
          displayForm: "Jean Martin",
          normalized: "jean martin",
        },
        slug: `jean-martin-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });

    const response = await GET(search("jean", `&treeId=${tree.id}`));
    const body = (await response.json()) as { results: unknown[] };
    expect(body.results).toHaveLength(1);
  });

  it("refuse un arbre dont on n'est pas membre", async () => {
    const other = await createTestUser();
    const tree = await createTestTree(other.user.id);

    const response = await GET(search("x", `&treeId=${tree.id}`));
    expect(response.status).toBe(403);
  });

  it("recherche les sources", async () => {
    const tree = await createTestTree(userId);
    await prisma.source.create({
      data: {
        treeId: tree.id,
        title: "Registre paroissial de Paris",
        slug: `registre-${Date.now()}`,
        type: "REGISTRY",
      },
    });

    const response = await GET(search("paroissial", "&type=source"));
    const body = (await response.json()) as {
      results: { type: string; title: string }[];
    };
    expect(body.results).toHaveLength(1);
    expect(body.results[0].type).toBe("source");
  });

  it("retrouve toutes les personnes portant le même nom de famille", async () => {
    const tree = await createTestTree(userId);
    // Plus de 50 personnes du même patronyme : sans filtre en base, le
    // `take: 50` tronquerait avant la notation et ne renverrait qu'une partie.
    for (let i = 0; i < 60; i++) {
      await prisma.person.create({
        data: {
          name: {
            givenNames: [`Prénom${i + 1}`],
            surnameParts: ["Swale"],
            displayForm: `Prénom${i + 1} Swale`,
            normalized: `prenom${i + 1} swale`,
          },
          slug: `swale-${i}-${Date.now()}`,
          memberships: { create: [{ treeId: tree.id }] },
        },
      });
    }

    const response = await GET(search("swale"));
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      results: { type: string; name: string }[];
    };
    expect(body.results).toHaveLength(60);
  });

  // Les noms sont enregistrés par l'application sans champ `normalized`
  // (voir `serializeName`) : la recherche ne doit pas en dépendre.
  it("retrouve une personne enregistrée telle que le fait l'application", async () => {
    const tree = await createTestTree(userId);
    await prisma.person.create({
      data: {
        name: { givenNames: ["Annick"], surnameParts: ["Camelot"] },
        slug: `annick-camelot-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });

    const response = await GET(search("CAMELOT annick"));
    const body = (await response.json()) as {
      results: { type: string; name: string }[];
    };
    expect(body.results.map((r) => r.name)).toEqual(["Annick Camelot"]);
  });

  it("recherche les sources sans tenir compte des accents ni de la casse", async () => {
    const tree = await createTestTree(userId);
    await prisma.source.create({
      data: {
        treeId: tree.id,
        title: "Registres de l'Église Saint-Étienne",
        slug: `eglise-${Date.now()}`,
        type: "REGISTRY",
      },
    });

    const response = await GET(search("eglise etienne", "&type=source"));
    const body = (await response.json()) as { results: { title: string }[] };
    expect(body.results.map((r) => r.title)).toEqual(["Registres de l'Église Saint-Étienne"]);
  });

  it("retrouve un fait par le nom de la personne concernée", async () => {
    const tree = await createTestTree(userId);
    const person = await prisma.person.create({
      data: {
        name: { givenNames: ["Léon"], surnameParts: ["Garnier"] },
        slug: `leon-garnier-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });
    await prisma.event.create({
      data: {
        treeId: tree.id,
        type: "BIRTH",
        participations: { create: [{ personId: person.id, role: "PRIMARY" }] },
      },
    });

    const response = await GET(search("leon garnier", "&type=event"));
    const body = (await response.json()) as { results: { participant: string }[] };
    expect(body.results.map((r) => r.participant)).toEqual(["Léon Garnier"]);
  });
});