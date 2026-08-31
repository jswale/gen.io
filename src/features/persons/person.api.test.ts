import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { GET, POST } from "@/app/api/v1/persons/route";
import {
  GET as getPerson,
  PATCH,
  DELETE,
} from "@/app/api/v1/persons/[id]/route";
import { POST as addMembership } from "@/app/api/v1/persons/[id]/memberships/route";
import { DELETE as removeMembership } from "@/app/api/v1/persons/[id]/memberships/[treeId]/route";

function request(
  url: string,
  body?: unknown,
  method: "POST" | "PATCH" = "POST",
): NextRequest {
  return new NextRequest(url, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

function compoundParams(id: string, treeId: string) {
  return { params: Promise.resolve({ id, treeId }) };
}

async function createTree(name = "Famille Test", slug = "famille-test"): Promise<string> {
  const tree = await prisma.tree.create({ data: { name, slug } });
  return tree.id;
}

describe("API v1 — persons", () => {
  afterEach(async () => {
    await prisma.membership.deleteMany();
    await prisma.person.deleteMany();
    await prisma.tree.deleteMany();
  });

  it("crée une personne avec un nom composé et la rattache à l'arbre", async () => {
    const treeId = await createTree();

    const response = await POST(
      request("http://localhost/api/v1/persons", {
        treeId,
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
    expect(membership[0].treeId).toBe(treeId);
  });

  it("rejette une création sans nom", async () => {
    const treeId = await createTree();
    const response = await POST(
      request("http://localhost/api/v1/persons", {
        treeId,
        name: { givenNames: [], surnameParts: [] },
      }),
    );
    expect(response.status).toBe(400);
    expect(await prisma.person.count()).toBe(0);
  });

  it("rejette une création sans arbre ou avec arbre inconnu", async () => {
    const noTree = await POST(
      request("http://localhost/api/v1/persons", {
        name: { givenNames: ["Marie"], surnameParts: ["Martin"] },
      }),
    );
    expect(noTree.status).toBe(400);

    const unknownTree = await POST(
      request("http://localhost/api/v1/persons", {
        treeId: "inconnu",
        name: { givenNames: ["Marie"], surnameParts: ["Martin"] },
      }),
    );
    expect(unknownTree.status).toBe(404);
  });

  it("liste les personnes d'un arbre via le filtre treeId", async () => {
    const treeId = await createTree();
    const otherTreeId = await createTree("Autre Famille", "autre-famille");

    await prisma.person.create({
      data: {
        name: { givenNames: ["Marie"], surnameParts: ["Martin"], displayForm: "Marie Martin", normalized: "marie martin" },
        slug: "marie-martin",
        memberships: { create: [{ treeId }] },
      },
    });
    await prisma.person.create({
      data: {
        name: { givenNames: ["Jean"], surnameParts: ["Dupont"], displayForm: "Jean Dupont", normalized: "jean dupont" },
        slug: "jean-dupont",
        memberships: { create: [{ treeId: otherTreeId }] },
      },
    });

    const response = await GET(
      new NextRequest("http://localhost/api/v1/persons?treeId=" + treeId),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      persons: { name: { displayForm: string } }[];
    };
    expect(body.persons).toHaveLength(1);
    expect(body.persons[0].name.displayForm).toBe("Marie Martin");
  });

  it("renvoie une personne par son id", async () => {
    const person = await prisma.person.create({
      data: {
        name: { givenNames: ["Jeanne"], surnameParts: ["DUMONT"], originalForm: "Jeanne Dumont", displayForm: "Jeanne DUMONT", normalized: "jeanne dumont" },
        slug: "jeanne-dumont",
      },
    });

    const response = await getPerson(
      new NextRequest("http://localhost/api/v1/persons/" + person.id),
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
    const person = await prisma.person.create({
      data: {
        name: { givenNames: ["Jeanne"], surnameParts: ["Dumont"], displayForm: "Jeanne Dumont", normalized: "jeanne dumont" },
        slug: "jeanne-dumont",
      },
    });

    const response = await PATCH(
      request(
        "http://localhost/api/v1/persons/" + person.id,
        {
          name: {
            givenNames: ["Jeanne", "Marie"],
            surnameParts: ["Dumont"],
          },
        },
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
    // la forme affichée est dérivée à la lecture, sans détruire l'original
    const { parseName } = await import("@/lib/domain/names/persist");
    expect(parseName(updated!.name).displayForm).toBe("Jeanne Marie Dumont");
  });

  it("supprime logiquement une personne (corbeille)", async () => {
    const treeId = await createTree();
    const person = await prisma.person.create({
      data: {
        name: { givenNames: ["Marie"], surnameParts: ["Martin"], displayForm: "Marie Martin", normalized: "marie martin" },
        slug: "marie-martin",
        memberships: { create: [{ treeId }] },
      },
    });

    const response = await DELETE(
      new NextRequest("http://localhost/api/v1/persons/" + person.id),
      params(person.id),
    );
    expect(response.status).toBe(200);
    const deleted = await prisma.person.findUnique({ where: { id: person.id } });
    expect(deleted?.status).toBe("DELETED");
    // les rattachements sont conservés (suppression logique)
    expect(await prisma.membership.count()).toBe(1);
  });

  it("ajoute puis retire une personne d'un arbre", async () => {
    const treeId = await createTree();
    const person = await prisma.person.create({
      data: {
        name: { givenNames: ["Marie"], surnameParts: ["Martin"], displayForm: "Marie Martin", normalized: "marie martin" },
        slug: "marie-martin",
      },
    });

    const add = await addMembership(
      request("http://localhost/api/v1/persons/" + person.id + "/memberships", {
        treeId,
      }),
      params(person.id),
    );
    expect(add.status).toBe(201);
    expect(await prisma.membership.count()).toBe(1);

    const remove = await removeMembership(
      new NextRequest(
        "http://localhost/api/v1/persons/" + person.id + "/memberships/" + treeId,
      ),
      compoundParams(person.id, treeId),
    );
    expect(remove.status).toBe(200);
    expect(await prisma.membership.count()).toBe(0);
  });
});