import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { POST as addSpouse } from "@/app/api/v1/trees/[id]/spouse/route";
import { POST as addChild } from "@/app/api/v1/trees/[id]/child/route";
import { POST as addSibling } from "@/app/api/v1/trees/[id]/sibling/route";
import { POST as addParent } from "@/app/api/v1/trees/[id]/parents/route";
import { createTestTree, createTestUser, authedRequest } from "@/test/auth-helper";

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

const newPerson = {
  name: { givenNames: ["Nouvelle"], surnameParts: ["Personne"] },
  gender: "FEMALE",
};

describe("API v1 — ajout depuis la fiche généalogique (conjoint/enfant/frère-sœur)", () => {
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
    await prisma.change.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  describe("POST .../spouse", () => {
    it("crée le conjoint et la relation UNION", async () => {
      const tree = await createTestTree(userId);
      const person = await makePerson(tree.id, "Jonathan");

      const response = await addSpouse(
        authedRequest(`http://localhost/api/v1/trees/${tree.id}/spouse`, token, {
          personId: person.id,
          person: newPerson,
        }),
        params(tree.id),
      );
      expect(response.status).toBe(201);
      const body = (await response.json()) as {
        spouse: { id: string };
        relation: { id: string; type: string };
      };
      expect(body.relation.type).toBe("UNION");
      expect(await prisma.person.count()).toBe(2);

      const participations = await prisma.relationParticipation.findMany({
        where: { relationId: body.relation.id },
      });
      expect(participations.map((p) => p.role)).toEqual(["SPOUSE", "SPOUSE"]);
      expect(participations.map((p) => p.personId).sort()).toEqual(
        [person.id, body.spouse.id].sort(),
      );
    });

    it("rejette une personne hors de l'arbre", async () => {
      const tree = await createTestTree(userId);
      const response = await addSpouse(
        authedRequest(`http://localhost/api/v1/trees/${tree.id}/spouse`, token, {
          personId: "inconnu",
          person: newPerson,
        }),
        params(tree.id),
      );
      expect(response.status).toBe(404);
      expect(await prisma.person.count()).toBe(0);
    });
  });

  describe("POST .../child", () => {
    it("crée l'enfant et le relie au seul parent quand aucun conjoint n'est connu", async () => {
      const tree = await createTestTree(userId);
      const person = await makePerson(tree.id, "Jonathan");

      const response = await addChild(
        authedRequest(`http://localhost/api/v1/trees/${tree.id}/child`, token, {
          personId: person.id,
          person: newPerson,
        }),
        params(tree.id),
      );
      expect(response.status).toBe(201);
      const body = (await response.json()) as { child: { id: string }; relation: { id: string } };
      const participations = await prisma.relationParticipation.findMany({
        where: { relationId: body.relation.id },
        orderBy: { role: "asc" },
      });
      expect(participations.map((p) => p.role)).toEqual(["CHILD", "PARENT"]);
      expect(
        participations.some((p) => p.role === "PARENT" && p.personId === person.id),
      ).toBe(true);
    });

    it("ajoute aussi le conjoint comme second parent quand exactement un conjoint est connu", async () => {
      const tree = await createTestTree(userId);
      const person = await makePerson(tree.id, "Jonathan");
      const spouse = await makePerson(tree.id, "Claire");
      await union(tree.id, person.id, spouse.id);

      const response = await addChild(
        authedRequest(`http://localhost/api/v1/trees/${tree.id}/child`, token, {
          personId: person.id,
          person: newPerson,
        }),
        params(tree.id),
      );
      expect(response.status).toBe(201);
      const body = (await response.json()) as { relation: { id: string } };
      const participations = await prisma.relationParticipation.findMany({
        where: { relationId: body.relation.id },
      });
      const parentIds = participations.filter((p) => p.role === "PARENT").map((p) => p.personId);
      expect(parentIds.sort()).toEqual([person.id, spouse.id].sort());
    });

    it("ne devine pas de second parent quand plusieurs conjoints sont connus", async () => {
      const tree = await createTestTree(userId);
      const person = await makePerson(tree.id, "Jonathan");
      const spouse1 = await makePerson(tree.id, "Claire");
      const spouse2 = await makePerson(tree.id, "Anne");
      await union(tree.id, person.id, spouse1.id);
      await union(tree.id, person.id, spouse2.id);

      const response = await addChild(
        authedRequest(`http://localhost/api/v1/trees/${tree.id}/child`, token, {
          personId: person.id,
          person: newPerson,
        }),
        params(tree.id),
      );
      expect(response.status).toBe(201);
      const body = (await response.json()) as { relation: { id: string } };
      const participations = await prisma.relationParticipation.findMany({
        where: { relationId: body.relation.id },
      });
      const parentIds = participations.filter((p) => p.role === "PARENT").map((p) => p.personId);
      expect(parentIds).toEqual([person.id]);
    });

    it("utilise le spouseId explicite pour lever l'ambiguïté quand plusieurs conjoints sont connus", async () => {
      const tree = await createTestTree(userId);
      const person = await makePerson(tree.id, "Jonathan");
      const spouse1 = await makePerson(tree.id, "Claire");
      const spouse2 = await makePerson(tree.id, "Anne");
      await union(tree.id, person.id, spouse1.id);
      await union(tree.id, person.id, spouse2.id);

      const response = await addChild(
        authedRequest(`http://localhost/api/v1/trees/${tree.id}/child`, token, {
          personId: person.id,
          spouseId: spouse1.id,
          person: newPerson,
        }),
        params(tree.id),
      );
      expect(response.status).toBe(201);
      const body = (await response.json()) as { relation: { id: string } };
      const participations = await prisma.relationParticipation.findMany({
        where: { relationId: body.relation.id },
      });
      const parentIds = participations.filter((p) => p.role === "PARENT").map((p) => p.personId).sort();
      expect(parentIds).toEqual([person.id, spouse1.id].sort());
    });

    it("ignore un spouseId qui n'est pas réellement un conjoint connu de la personne", async () => {
      const tree = await createTestTree(userId);
      const person = await makePerson(tree.id, "Jonathan");
      const stranger = await makePerson(tree.id, "Inconnu");

      const response = await addChild(
        authedRequest(`http://localhost/api/v1/trees/${tree.id}/child`, token, {
          personId: person.id,
          spouseId: stranger.id,
          person: newPerson,
        }),
        params(tree.id),
      );
      expect(response.status).toBe(201);
      const body = (await response.json()) as { relation: { id: string } };
      const participations = await prisma.relationParticipation.findMany({
        where: { relationId: body.relation.id },
      });
      const parentIds = participations.filter((p) => p.role === "PARENT").map((p) => p.personId);
      expect(parentIds).toEqual([person.id]);
    });

    it("crée le lien même sans nom de famille (facultatif)", async () => {
      const tree = await createTestTree(userId);
      const person = await makePerson(tree.id, "Jonathan");

      const response = await addChild(
        authedRequest(`http://localhost/api/v1/trees/${tree.id}/child`, token, {
          personId: person.id,
          person: { name: { givenNames: ["Prénom"], surnameParts: [] }, gender: "UNKNOWN" },
        }),
        params(tree.id),
      );
      expect(response.status).toBe(201);
      const body = (await response.json()) as { child: { id: string }; relation: { id: string } };
      const participations = await prisma.relationParticipation.findMany({
        where: { relationId: body.relation.id },
      });
      expect(
        participations.some((p) => p.role === "CHILD" && p.personId === body.child.id),
      ).toBe(true);
    });
  });

  describe("POST .../sibling", () => {
    it("rattache le nouveau frère/soeur à chaque parent déjà connu", async () => {
      const tree = await createTestTree(userId);
      const dad = await makePerson(tree.id, "Papa");
      const mom = await makePerson(tree.id, "Maman");
      const person = await makePerson(tree.id, "Jonathan");
      await parentChild(tree.id, [dad.id, mom.id], person.id);

      const response = await addSibling(
        authedRequest(`http://localhost/api/v1/trees/${tree.id}/sibling`, token, {
          personId: person.id,
          person: newPerson,
        }),
        params(tree.id),
      );
      expect(response.status).toBe(201);
      const body = (await response.json()) as { sibling: { id: string }; relations: { id: string }[] };
      expect(body.relations).toHaveLength(2);

      const participations = await prisma.relationParticipation.findMany({
        where: { relationId: { in: body.relations.map((r) => r.id) } },
      });
      const parentIds = participations
        .filter((p) => p.role === "PARENT")
        .map((p) => p.personId)
        .sort();
      expect(parentIds).toEqual([dad.id, mom.id].sort());
      expect(
        participations.filter((p) => p.role === "CHILD").every((p) => p.personId === body.sibling.id),
      ).toBe(true);
    });

    it("rejette l'ajout quand la personne n'a aucun parent connu", async () => {
      const tree = await createTestTree(userId);
      const person = await makePerson(tree.id, "Jonathan");

      const response = await addSibling(
        authedRequest(`http://localhost/api/v1/trees/${tree.id}/sibling`, token, {
          personId: person.id,
          person: newPerson,
        }),
        params(tree.id),
      );
      expect(response.status).toBe(400);
      expect(await prisma.person.count()).toBe(1);
    });
  });

  describe("POST .../parents", () => {
    it("relie le nouveau parent à l'enfant et à toute sa fratrie déjà connue", async () => {
      const tree = await createTestTree(userId);
      const mom = await makePerson(tree.id, "Maman");
      const jonathan = await makePerson(tree.id, "Jonathan");
      const sarah = await makePerson(tree.id, "Sarah");
      await parentChild(tree.id, [mom.id], jonathan.id);
      await parentChild(tree.id, [mom.id], sarah.id);

      const response = await addParent(
        authedRequest(`http://localhost/api/v1/trees/${tree.id}/parents`, token, {
          childId: jonathan.id,
          person: newPerson,
        }),
        params(tree.id),
      );
      expect(response.status).toBe(201);
      const body = (await response.json()) as {
        parent: { id: string };
        relations: { id: string }[];
      };
      expect(body.relations).toHaveLength(2);

      const participations = await prisma.relationParticipation.findMany({
        where: { relationId: { in: body.relations.map((r) => r.id) } },
      });
      const childIds = participations
        .filter((p) => p.role === "CHILD")
        .map((p) => p.personId)
        .sort();
      expect(childIds).toEqual([jonathan.id, sarah.id].sort());
      expect(
        participations.filter((p) => p.role === "PARENT").every((p) => p.personId === body.parent.id),
      ).toBe(true);
    });

    it("ne relie qu'à l'enfant lui-même quand il n'a pas encore de parent connu", async () => {
      const tree = await createTestTree(userId);
      const jonathan = await makePerson(tree.id, "Jonathan");

      const response = await addParent(
        authedRequest(`http://localhost/api/v1/trees/${tree.id}/parents`, token, {
          childId: jonathan.id,
          person: newPerson,
        }),
        params(tree.id),
      );
      expect(response.status).toBe(201);
      const body = (await response.json()) as { relations: { id: string }[] };
      expect(body.relations).toHaveLength(1);
    });
  });
});
