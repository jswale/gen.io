import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { GET, POST } from "@/app/api/v1/relations/route";
import { GET as getRelation, DELETE } from "@/app/api/v1/relations/[id]/route";
import {
  createTestTree,
  createTestUser,
  authedRequest,
  authedGet,
} from "@/test/auth-helper";

let token = "";
let userId = "";

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

async function seedTreeWithPersons(count = 2) {
  const tree = await createTestTree(userId);
  const persons = [];
  for (let i = 0; i < count; i += 1) {
    const person = await prisma.person.create({
      data: {
        name: {
          givenNames: [`Personne ${i + 1}`],
          surnameParts: ["Test"],
          displayForm: `Personne ${i + 1} Test`,
          normalized: `personne ${i + 1} test`,
        },
        slug: `personne-${i + 1}-test-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });
    persons.push(person);
  }
  return { tree, persons };
}

describe("API v1 — relations", () => {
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

  it("crée une union entre deux personnes de l'arbre", async () => {
    const { tree, persons } = await seedTreeWithPersons();

    const response = await POST(
      authedRequest("http://localhost/api/v1/relations", token, {
        treeId: tree.id,
        type: "UNION",
        certainty: "HIGH",
        participations: [
          { personId: persons[0].id, role: "SPOUSE", sequence: 1 },
          { personId: persons[1].id, role: "SPOUSE", sequence: 2 },
        ],
      }),
    );
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      relation: { type: string; participations: { role: string; person: { name: { displayForm: string } } }[] };
    };
    expect(body.relation.type).toBe("UNION");
    expect(body.relation.participations).toHaveLength(2);
    expect(await prisma.relation.count()).toBe(1);
    expect(await prisma.relationParticipation.count()).toBe(2);
  });

  it("crée une relation parent-enfant", async () => {
    const { tree, persons } = await seedTreeWithPersons(3);

    const response = await POST(
      authedRequest("http://localhost/api/v1/relations", token, {
        treeId: tree.id,
        type: "PARENT_CHILD",
        certainty: "MEDIUM",
        participations: [
          { personId: persons[0].id, role: "PARENT" },
          { personId: persons[2].id, role: "CHILD" },
        ],
      }),
    );
    expect(response.status).toBe(201);
    expect(await prisma.relation.count()).toBe(1);
  });

  it("rejette une relation dont un participant n'appartient pas à l'arbre", async () => {
    const { tree, persons } = await seedTreeWithPersons();
    const outsider = await prisma.person.create({
      data: {
        name: { givenNames: ["X"], surnameParts: ["Y"], displayForm: "X Y", normalized: "x y" },
        slug: `x-y-${Date.now()}`,
      },
    });

    const response = await POST(
      authedRequest("http://localhost/api/v1/relations", token, {
        treeId: tree.id,
        type: "UNION",
        certainty: "HIGH",
        participations: [
          { personId: persons[0].id, role: "SPOUSE" },
          { personId: outsider.id, role: "SPOUSE" },
        ],
      }),
    );
    expect(response.status).toBe(400);
    expect(await prisma.relation.count()).toBe(0);
  });

  it("rejette une relation invalide (auto-référence)", async () => {
    const { tree, persons } = await seedTreeWithPersons();

    const response = await POST(
      authedRequest("http://localhost/api/v1/relations", token, {
        treeId: tree.id,
        type: "UNION",
        certainty: "HIGH",
        participations: [
          { personId: persons[0].id, role: "SPOUSE" },
          { personId: persons[0].id, role: "SPOUSE" },
        ],
      }),
    );
    expect(response.status).toBe(400);
  });

  it("rejette une relation dans un arbre inconnu", async () => {
    const response = await POST(
      authedRequest("http://localhost/api/v1/relations", token, {
        treeId: "inconnu",
        type: "UNION",
        certainty: "HIGH",
        participations: [
          { personId: "a", role: "SPOUSE" },
          { personId: "b", role: "SPOUSE" },
        ],
      }),
    );
    // le guard refuse l'accès avant la résolution de l'arbre
    expect(response.status).toBe(403);
  });

  it("liste les relations d'un arbre via le filtre treeId", async () => {
    const { tree, persons } = await seedTreeWithPersons();
    await prisma.relation.create({
      data: {
        treeId: tree.id,
        type: "UNION",
        certainty: "HIGH",
        participations: {
          create: [
            { personId: persons[0].id, role: "SPOUSE", sequence: 1 },
            { personId: persons[1].id, role: "SPOUSE", sequence: 2 },
          ],
        },
      },
    });

    const response = await GET(
      authedGet(`http://localhost/api/v1/relations?treeId=${tree.id}`, token),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { relations: unknown[] };
    expect(body.relations).toHaveLength(1);
  });

  it("renvoie 404 pour une relation inconnue", async () => {
    const response = await getRelation(
      authedGet("http://localhost/api/v1/relations/inconnu", token),
      params("inconnu"),
    );
    expect(response.status).toBe(404);
  });

  it("supprime une relation et ses participations", async () => {
    const { tree, persons } = await seedTreeWithPersons();
    const relation = await prisma.relation.create({
      data: {
        treeId: tree.id,
        type: "UNION",
        certainty: "HIGH",
        participations: {
          create: [
            { personId: persons[0].id, role: "SPOUSE", sequence: 1 },
            { personId: persons[1].id, role: "SPOUSE", sequence: 2 },
          ],
        },
      },
    });

    const response = await DELETE(
      authedGet("http://localhost/api/v1/relations/" + relation.id, token),
      params(relation.id),
    );
    expect(response.status).toBe(200);
    expect(await prisma.relation.count()).toBe(0);
    expect(await prisma.relationParticipation.count()).toBe(0);
  });
});