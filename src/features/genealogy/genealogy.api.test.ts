import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { GET } from "@/app/api/v1/trees/[id]/genealogy/route";
import { DELETE as deletePerson } from "@/app/api/v1/persons/[id]/route";
import { createTestTree, createTestUser, authedGet } from "@/test/auth-helper";

let token = "";
let userId = "";

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

async function makePerson(treeId: string, label: string) {
  const unique = `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return prisma.person.create({
    data: {
      name: {
        givenNames: [label],
        surnameParts: ["Test"],
        displayForm: `${label} Test`,
        normalized: `${label.toLowerCase()} test`,
      },
      slug: unique,
      memberships: { create: [{ treeId }] },
    },
  });
}

async function parentChild(treeId: string, parentIds: string[], childId: string) {
  return prisma.relation.create({
    data: {
      treeId,
      type: "PARENT_CHILD",
      certainty: "UNKNOWN",
      participations: {
        create: [
          ...parentIds.map((personId) => ({ personId, role: "PARENT" })),
          { personId: childId, role: "CHILD" },
        ],
      },
    },
  });
}

async function union(treeId: string, aId: string, bId: string) {
  return prisma.relation.create({
    data: {
      treeId,
      type: "UNION",
      certainty: "UNKNOWN",
      participations: {
        create: [
          { personId: aId, role: "SPOUSE" },
          { personId: bId, role: "SPOUSE" },
        ],
      },
    },
  });
}

/**
 * ggp -> gp -> parent -> (center + sibling)
 * center + spouse -> child -> grandchild -> greatGrandchild
 */
async function seedFamily(treeId: string) {
  const ggp = await makePerson(treeId, "GGP");
  const gp = await makePerson(treeId, "GP");
  const parent = await makePerson(treeId, "Parent");
  const center = await makePerson(treeId, "Center");
  const sibling = await makePerson(treeId, "Sibling");
  const spouse = await makePerson(treeId, "Spouse");
  const child = await makePerson(treeId, "Child");
  const grandchild = await makePerson(treeId, "Grandchild");
  const greatGrandchild = await makePerson(treeId, "GreatGrandchild");

  await parentChild(treeId, [ggp.id], gp.id);
  await parentChild(treeId, [gp.id], parent.id);
  await parentChild(treeId, [parent.id], center.id);
  await parentChild(treeId, [parent.id], sibling.id);
  await union(treeId, center.id, spouse.id);
  await parentChild(treeId, [center.id, spouse.id], child.id);
  await parentChild(treeId, [child.id], grandchild.id);
  await parentChild(treeId, [grandchild.id], greatGrandchild.id);

  return { ggp, gp, parent, center, sibling, spouse, child, grandchild, greatGrandchild };
}

type NeighborhoodBody = {
  centerId: string | null;
  persons: { id: string }[];
  relations: { id: string; type: string }[];
  boundary: Record<string, { hasMoreAncestors: boolean; hasMoreDescendants: boolean }>;
  totalPersons: number;
};

describe("API v1 — voisinage généalogique borné", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
  });

  afterEach(async () => {
    await prisma.relationParticipation.deleteMany();
    await prisma.relation.deleteMany();
    await prisma.membership.deleteMany();
    await prisma.person.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  it("charge n-2/n+2 autour de la personne demandée, avec la fratrie et le conjoint", async () => {
    const tree = await createTestTree(userId);
    const { ggp, gp, parent, center, sibling, spouse, child, grandchild, greatGrandchild } =
      await seedFamily(tree.id);

    const response = await GET(
      authedGet(
        `http://localhost/api/v1/trees/${tree.id}/genealogy?personId=${center.id}`,
        token,
      ),
      params(tree.id),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as NeighborhoodBody;
    const ids = body.persons.map((p) => p.id);

    // up=2 : parent + fratrie (niveau 1), grand-parent (niveau 2), pas l'arrière-grand-parent.
    expect(ids).toContain(parent.id);
    expect(ids).toContain(sibling.id);
    expect(ids).toContain(gp.id);
    expect(ids).not.toContain(ggp.id);
    // conjoint toujours inclus.
    expect(ids).toContain(spouse.id);
    // down=2 : enfant, petit-enfant, pas l'arrière-petit-enfant.
    expect(ids).toContain(child.id);
    expect(ids).toContain(grandchild.id);
    expect(ids).not.toContain(greatGrandchild.id);

    // Frontière : le grand-parent a un ascendant non chargé (ggp).
    expect(body.boundary[gp.id]?.hasMoreAncestors).toBe(true);
    // Le petit-enfant a un descendant non chargé (arrière-petit-enfant).
    expect(body.boundary[grandchild.id]?.hasMoreDescendants).toBe(true);
    // La personne centrale n'a pas de frontière descendante non résolue
    // au-delà de ce qui est chargé dans cette fenêtre pour son propre lien.
    expect(body.boundary[center.id]?.hasMoreAncestors).toBe(false);
    // 9 personnes au total dans l'arbre, seule une partie est chargée ici.
    expect(body.totalPersons).toBe(9);
    expect(ids.length).toBeLessThan(body.totalPersons);
  });

  it("« Afficher tout » (all=1) charge l'arbre entier sans indicateur de frontière", async () => {
    const tree = await createTestTree(userId);
    const seeded = await seedFamily(tree.id);

    const response = await GET(
      authedGet(`http://localhost/api/v1/trees/${tree.id}/genealogy?all=1`, token),
      params(tree.id),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as NeighborhoodBody;
    const ids = body.persons.map((p) => p.id);

    for (const person of Object.values(seeded)) {
      expect(ids).toContain(person.id);
    }
    expect(body.totalPersons).toBe(9);
    expect(body.persons.length).toBe(9);
    for (const flags of Object.values(body.boundary)) {
      expect(flags.hasMoreAncestors).toBe(false);
      expect(flags.hasMoreDescendants).toBe(false);
    }
  });

  it("étend le voisinage en remontant depuis une personne en bordure", async () => {
    const tree = await createTestTree(userId);
    const { ggp, gp, center } = await seedFamily(tree.id);

    const response = await GET(
      authedGet(
        `http://localhost/api/v1/trees/${tree.id}/genealogy?personId=${gp.id}&up=2&down=0`,
        token,
      ),
      params(tree.id),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as NeighborhoodBody;
    const ids = body.persons.map((p) => p.id);

    expect(ids).toContain(ggp.id);
    expect(ids).not.toContain(center.id);
    // Plus d'ascendant inconnu au-delà de ggp dans ce jeu de données.
    expect(body.boundary[ggp.id]?.hasMoreAncestors).toBe(false);
  });

  it("retombe sur la personne souche de l'arbre quand personId est omis", async () => {
    const tree = await createTestTree(userId);
    const { center, parent } = await seedFamily(tree.id);
    await prisma.tree.update({ where: { id: tree.id }, data: { rootPersonId: center.id } });

    const response = await GET(
      authedGet(`http://localhost/api/v1/trees/${tree.id}/genealogy`, token),
      params(tree.id),
    );
    const body = (await response.json()) as NeighborhoodBody;
    expect(body.centerId).toBe(center.id);
    expect(body.persons.map((p) => p.id)).toContain(parent.id);
  });

  it("exclut une personne supprimée logiquement (« Afficher tout »)", async () => {
    const tree = await createTestTree(userId);
    const seeded = await seedFamily(tree.id);

    const deleteResponse = await deletePerson(
      authedGet(`http://localhost/api/v1/persons/${seeded.sibling.id}`, token),
      params(seeded.sibling.id),
    );
    expect(deleteResponse.status).toBe(200);

    const response = await GET(
      authedGet(`http://localhost/api/v1/trees/${tree.id}/genealogy?all=1`, token),
      params(tree.id),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as NeighborhoodBody;
    const ids = body.persons.map((p) => p.id);

    expect(ids).not.toContain(seeded.sibling.id);
    expect(body.totalPersons).toBe(8);
    expect(body.persons.length).toBe(8);
  });

  it("refuse une personId qui n'appartient pas à l'arbre", async () => {
    const tree = await createTestTree(userId);
    await seedFamily(tree.id);
    const otherTree = await createTestTree(userId);
    const outsider = await makePerson(otherTree.id, "Outsider");

    const response = await GET(
      authedGet(
        `http://localhost/api/v1/trees/${tree.id}/genealogy?personId=${outsider.id}`,
        token,
      ),
      params(tree.id),
    );
    expect(response.status).toBe(404);
  });

  it("refuse l'accès à un non-membre de l'arbre", async () => {
    const tree = await createTestTree(userId);
    const { center } = await seedFamily(tree.id);
    const other = await createTestUser();

    const response = await GET(
      authedGet(
        `http://localhost/api/v1/trees/${tree.id}/genealogy?personId=${center.id}`,
        other.token,
      ),
      params(tree.id),
    );
    expect(response.status).toBe(403);
  });
});
