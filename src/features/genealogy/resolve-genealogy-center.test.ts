import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { resolveGenealogyCenter } from "@/lib/domain/genealogy/fetch-neighborhood";
import { createTestTree, createTestUser } from "@/test/auth-helper";

let userId = "";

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

describe("resolveGenealogyCenter", () => {
  beforeEach(async () => {
    const user = await createTestUser();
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

  it("retourne la personne souche quand elle est définie, sans requête supplémentaire", async () => {
    const tree = await createTestTree(userId);
    const someone = await makePerson(tree.id, "Root");
    const center = await resolveGenealogyCenter(tree.id, someone.id);
    expect(center).toBe(someone.id);
  });

  it("choisit la personne la plus reliée plutôt que le premier membre créé (îlot isolé)", async () => {
    // Import en masse typique : la première personne créée (par date) peut
    // appartenir à un petit îlot familial isolé, sans rapport avec le reste
    // de l'arbre — reproduit le cas signalé (import GEDCOM Swale).
    const tree = await createTestTree(userId);
    const islandParent = await makePerson(tree.id, "IslandParent");
    const islandChild = await makePerson(tree.id, "IslandChild");
    await parentChild(tree.id, [islandParent.id], islandChild.id);

    // Une lignée plus riche, créée après l'îlot.
    const gp = await makePerson(tree.id, "GP");
    const hub = await makePerson(tree.id, "Hub");
    const child1 = await makePerson(tree.id, "Child1");
    const child2 = await makePerson(tree.id, "Child2");
    const child3 = await makePerson(tree.id, "Child3");
    await parentChild(tree.id, [gp.id], hub.id);
    await parentChild(tree.id, [hub.id], child1.id);
    await parentChild(tree.id, [hub.id], child2.id);
    await parentChild(tree.id, [hub.id], child3.id);

    const center = await resolveGenealogyCenter(tree.id, null);
    expect(center).toBe(hub.id);
  });

  it("retombe sur le premier membre quand personne n'a de relation", async () => {
    const tree = await createTestTree(userId);
    const alone = await makePerson(tree.id, "Alone");
    const center = await resolveGenealogyCenter(tree.id, null);
    expect(center).toBe(alone.id);
  });

  it("retourne null pour un arbre sans membre", async () => {
    const tree = await createTestTree(userId);
    const center = await resolveGenealogyCenter(tree.id, null);
    expect(center).toBeNull();
  });
});
