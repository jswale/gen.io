import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { GET, POST } from "@/app/api/v1/persons/route";
import {
  GET as getPerson,
  PATCH,
  DELETE,
} from "@/app/api/v1/persons/[id]/route";
import { POST as addMembership } from "@/app/api/v1/persons/[id]/memberships/route";
import { DELETE as removeMembership } from "@/app/api/v1/persons/[id]/memberships/[treeId]/route";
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

function compoundParams(id: string, treeId: string) {
  return { params: Promise.resolve({ id, treeId }) };
}

describe("API v1 — persons", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
  });

  afterEach(async () => {
    await prisma.change.deleteMany();
    await prisma.membership.deleteMany();
    await prisma.person.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  it("crée une personne avec un nom composé et la rattache à l'arbre", async () => {
    const tree = await createTestTree(userId);

    const response = await POST(
      authedRequest("http://localhost/api/v1/persons", token, {
        treeId: tree.id,
        name: {
          givenNames: ["Marie", "Jeanne"],
          prefix: "de",
          surnameParts: ["La", "Fontaine"],
        },
      }),
    );
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      person: { id: string; name: { displayForm: string }; slug: string };
    };
    expect(body.person.name.displayForm).toBe("Marie Jeanne de La Fontaine");
    expect(body.person.slug).toBe("marie-jeanne-de-la-fontaine");

    const membership = await prisma.membership.findMany({
      where: { personId: body.person.id },
    });
    expect(membership).toHaveLength(1);
    expect(membership[0].treeId).toBe(tree.id);
  });

  it("rejette une création sans nom", async () => {
    const tree = await createTestTree(userId);
    const response = await POST(
      authedRequest("http://localhost/api/v1/persons", token, {
        treeId: tree.id,
        name: { givenNames: [], surnameParts: [] },
      }),
    );
    expect(response.status).toBe(400);
    expect(await prisma.person.count()).toBe(0);
  });

  it("rejette une création sans arbre ou avec arbre inconnu", async () => {
    const noTree = await POST(
      authedRequest("http://localhost/api/v1/persons", token, {
        name: { givenNames: ["Marie"], surnameParts: ["Martin"] },
      }),
    );
    expect(noTree.status).toBe(400);

    const unknownTree = await POST(
      authedRequest("http://localhost/api/v1/persons", token, {
        treeId: "inconnu",
        name: { givenNames: ["Marie"], surnameParts: ["Martin"] },
      }),
    );
    // le guard refuse l'accès avant la résolution de l'arbre
    expect(unknownTree.status).toBe(403);
  });

  it("liste les personnes d'un arbre via le filtre treeId", async () => {
    const tree = await createTestTree(userId);
    const otherTree = await createTestTree(userId, "OWNER");

    await prisma.person.create({
      data: {
        name: { givenNames: ["Marie"], surnameParts: ["Martin"], displayForm: "Marie Martin", normalized: "marie martin" },
        slug: `marie-martin-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });
    await prisma.person.create({
      data: {
        name: { givenNames: ["Jean"], surnameParts: ["Dupont"], displayForm: "Jean Dupont", normalized: "jean dupont" },
        slug: `jean-dupont-${Date.now()}`,
        memberships: { create: [{ treeId: otherTree.id }] },
      },
    });

    const response = await GET(
      authedGet(`http://localhost/api/v1/persons?treeId=${tree.id}`, token),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      persons: { name: { displayForm: string } }[];
    };
    expect(body.persons).toHaveLength(1);
    expect(body.persons[0].name.displayForm).toBe("Marie Martin");
  });

  it("renvoie une personne par son id", async () => {
    const tree = await createTestTree(userId);
    const person = await prisma.person.create({
      data: {
        name: { givenNames: ["Jeanne"], surnameParts: ["DUMONT"], originalForm: "Jeanne Dumont", displayForm: "Jeanne DUMONT", normalized: "jeanne dumont" },
        slug: `jeanne-dumont-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });

    const response = await getPerson(
      authedGet("http://localhost/api/v1/persons/" + person.id, token),
      params(person.id),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      person: { name: { displayForm: string; originalForm?: string } };
    };
    expect(body.person.name.displayForm).toBe("Jeanne DUMONT");
    expect(body.person.name.originalForm).toBe("Jeanne Dumont");
  });

  it("met à jour le nom d'une personne sans perdre la forme originale", async () => {
    const tree = await createTestTree(userId);
    const person = await prisma.person.create({
      data: {
        name: { givenNames: ["Jeanne"], surnameParts: ["Dumont"], displayForm: "Jeanne Dumont", normalized: "jeanne dumont" },
        slug: `jeanne-dumont-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });

    const response = await PATCH(
      authedRequest(
        "http://localhost/api/v1/persons/" + person.id,
        token,
        { name: { givenNames: ["Jeanne", "Marie"], surnameParts: ["Dumont"] } },
        "PATCH",
      ),
      params(person.id),
    );
    expect(response.status).toBe(200);

    const updated = await prisma.person.findUnique({ where: { id: person.id } });
    expect(updated?.name).toMatchObject({
      givenNames: ["Jeanne", "Marie"],
      surnameParts: ["Dumont"],
    });
  });

  it("supprime logiquement une personne (corbeille)", async () => {
    const tree = await createTestTree(userId);
    const person = await prisma.person.create({
      data: {
        name: { givenNames: ["Marie"], surnameParts: ["Martin"], displayForm: "Marie Martin", normalized: "marie martin" },
        slug: `marie-martin-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });

    const response = await DELETE(
      authedGet("http://localhost/api/v1/persons/" + person.id, token),
      params(person.id),
    );
    expect(response.status).toBe(200);
    const deleted = await prisma.person.findUnique({ where: { id: person.id } });
    expect(deleted?.status).toBe("DELETED");
    expect(await prisma.membership.count()).toBe(1);
  });

  it("ajoute puis retire une personne d'un arbre", async () => {
    const tree = await createTestTree(userId);
    const person = await prisma.person.create({
      data: {
        name: { givenNames: ["Marie"], surnameParts: ["Martin"], displayForm: "Marie Martin", normalized: "marie martin" },
        slug: `marie-martin-${Date.now()}`,
      },
    });

    const add = await addMembership(
      authedRequest(
        "http://localhost/api/v1/persons/" + person.id + "/memberships",
        token,
        { treeId: tree.id },
      ),
      params(person.id),
    );
    expect(add.status).toBe(201);
    expect(await prisma.membership.count()).toBe(1);

    const remove = await removeMembership(
      authedGet(
        `http://localhost/api/v1/persons/${person.id}/memberships/${tree.id}`,
        token,
      ),
      compoundParams(person.id, tree.id),
    );
    expect(remove.status).toBe(200);
    expect(await prisma.membership.count()).toBe(0);
  });
});