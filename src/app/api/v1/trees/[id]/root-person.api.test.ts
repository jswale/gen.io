import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { POST as setRootPerson } from "@/app/api/v1/trees/[id]/root-person/route";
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

describe("API v1 — POST .../root-person", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
  });

  afterEach(async () => {
    await prisma.membership.deleteMany();
    await prisma.person.deleteMany();
    await prisma.change.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  it("définit la personne centrale de l'arbre", async () => {
    const tree = await createTestTree(userId);
    const person = await makePerson(tree.id, "Jonathan");

    const response = await setRootPerson(
      authedRequest(`http://localhost/api/v1/trees/${tree.id}/root-person`, token, {
        personId: person.id,
      }),
      params(tree.id),
    );
    expect(response.status).toBe(200);

    const updated = await prisma.tree.findUnique({ where: { id: tree.id } });
    expect(updated?.rootPersonId).toBe(person.id);
  });

  it("remplace la personne centrale déjà définie", async () => {
    const tree = await createTestTree(userId);
    const first = await makePerson(tree.id, "Jonathan");
    const second = await makePerson(tree.id, "Claire");
    await prisma.tree.update({ where: { id: tree.id }, data: { rootPersonId: first.id } });

    const response = await setRootPerson(
      authedRequest(`http://localhost/api/v1/trees/${tree.id}/root-person`, token, {
        personId: second.id,
      }),
      params(tree.id),
    );
    expect(response.status).toBe(200);

    const updated = await prisma.tree.findUnique({ where: { id: tree.id } });
    expect(updated?.rootPersonId).toBe(second.id);
  });

  it("rejette une personne qui n'appartient pas à l'arbre", async () => {
    const tree = await createTestTree(userId);
    const otherTree = await createTestTree(userId);
    const stranger = await makePerson(otherTree.id, "Etranger");

    const response = await setRootPerson(
      authedRequest(`http://localhost/api/v1/trees/${tree.id}/root-person`, token, {
        personId: stranger.id,
      }),
      params(tree.id),
    );
    expect(response.status).toBe(404);

    const updated = await prisma.tree.findUnique({ where: { id: tree.id } });
    expect(updated?.rootPersonId).toBeNull();
  });

  it("rejette une requête sans personId", async () => {
    const tree = await createTestTree(userId);
    const response = await setRootPerson(
      authedRequest(`http://localhost/api/v1/trees/${tree.id}/root-person`, token, {}),
      params(tree.id),
    );
    expect(response.status).toBe(400);
  });
});
