import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { POST as createTree } from "@/app/api/v1/trees/route";
import { POST as addParent } from "@/app/api/v1/trees/[id]/parents/route";
import { createTestTree, createTestUser, authedRequest } from "@/test/auth-helper";

let token = "";
let userId = "";

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

const rootPerson = {
  name: { givenNames: ["Marie"], surnameParts: ["Dupont"], prefix: "de" },
  gender: "FEMALE",
  birthDate: { start: { year: 1800, month: 4 } },
  birthPlace: "Paris",
};

describe("API v1 — création d'arbre avec personne souche", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
  });

  afterEach(async () => {
    await prisma.eventParticipation.deleteMany();
    await prisma.event.deleteMany();
    await prisma.relationParticipation.deleteMany();
    await prisma.relation.deleteMany();
    await prisma.place.deleteMany();
    await prisma.membership.deleteMany();
    await prisma.person.deleteMany();
    await prisma.change.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  it("crée l'arbre, la souche et sa naissance en une seule requête", async () => {
    const response = await createTree(
      authedRequest("http://localhost/api/v1/trees", token, { rootPerson }),
    );
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      tree: { id: string; name: string; slug: string };
      person: { id: string; name: { displayForm: string }; gender: string };
    };
    expect(body.tree.name).toBe("Famille Dupont");
    expect(body.tree.slug).toBe("famille-dupont");
    expect(body.person.name.displayForm).toBe("Marie de Dupont");
    expect(body.person.gender).toBe("FEMALE");

    expect(await prisma.person.count()).toBe(1);
    expect(await prisma.membership.count()).toBe(1);
    expect(await prisma.event.count()).toBe(1);
    const event = await prisma.event.findFirst();
    expect(event?.type).toBe("BIRTH");
    expect(event?.date).toEqual({ start: { year: 1800, month: 4 } });
    expect(await prisma.place.count()).toBe(1);
  });

  it("accepte un nom d'arbre fourni en plus de la souche", async () => {
    const response = await createTree(
      authedRequest("http://localhost/api/v1/trees", token, {
        name: "Famille Martin-Croix",
        rootPerson,
      }),
    );
    expect(response.status).toBe(201);
    const body = (await response.json()) as { tree: { slug: string } };
    expect(body.tree.slug).toBe("famille-martin-croix");
  });

  it("rejette une souche invalide sans créer d'arbre", async () => {
    const response = await createTree(
      authedRequest("http://localhost/api/v1/trees", token, {
        rootPerson: { name: { givenNames: [], surnameParts: [] } },
      }),
    );
    expect(response.status).toBe(400);
    expect(await prisma.tree.count()).toBe(0);
    expect(await prisma.person.count()).toBe(0);
  });

  it("stocke le genre et crée un événement DEATH quand une date de décès existe", async () => {
    const response = await createTree(
      authedRequest("http://localhost/api/v1/trees", token, {
        rootPerson: {
          ...rootPerson,
          deathDate: { start: { year: 1860 } },
          deathPlace: "Lyon",
        },
      }),
    );
    expect(response.status).toBe(201);

    const person = await prisma.person.findFirst();
    expect(person?.gender).toBe("FEMALE");
    const events = await prisma.event.findMany({ orderBy: { type: "asc" } });
    expect(events.map((e) => e.type)).toEqual(["BIRTH", "DEATH"]);
    expect(await prisma.place.count()).toBe(2);
  });

  it("ajoute un parent et relie la souche à son enfant", async () => {
    const created = await createTree(
      authedRequest("http://localhost/api/v1/trees", token, { rootPerson }),
    );
    const treeBody = (await created.json()) as {
      tree: { id: string };
      person: { id: string };
    };

    const response = await addParent(
      authedRequest(
        `http://localhost/api/v1/trees/${treeBody.tree.id}/parents`,
        token,
        {
          childId: treeBody.person.id,
          person: {
            name: { givenNames: ["Jean"], surnameParts: ["Martin"] },
            gender: "MALE",
          },
        },
      ),
      params(treeBody.tree.id),
    );
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      parent: { id: string };
      relations: { type: string }[];
    };
    expect(body.relations).toHaveLength(1);
    expect(body.relations[0].type).toBe("PARENT_CHILD");
    expect(await prisma.relation.count()).toBe(1);
    expect(await prisma.person.count()).toBe(2);

    const participations = await prisma.relationParticipation.findMany({
      orderBy: { role: "asc" },
    });
    expect(participations.map((p) => p.role)).toEqual(["CHILD", "PARENT"]);
    expect(
      participations.some((p) => p.role === "CHILD" && p.personId === treeBody.person.id),
    ).toBe(true);
    expect(
      participations.some((p) => p.role === "PARENT" && p.personId === body.parent.id),
    ).toBe(true);
  });

  it("crée les parents (père et mère) avec l'arbre en une seule requête", async () => {
    const response = await createTree(
      authedRequest("http://localhost/api/v1/trees", token, {
        rootPerson,
        parents: {
          father: {
            name: { givenNames: ["Jean"], surnameParts: ["Martin"] },
            gender: "MALE",
          },
          mother: {
            name: { givenNames: ["Charlotte"], surnameParts: ["Robert"] },
          },
        },
      }),
    );
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      tree: { id: string };
      person: { id: string };
      parents: { father: { id: string }; mother: { id: string } };
      unionId: string | null;
    };
    expect(body.parents.father.id).toBeTruthy();
    expect(body.parents.mother.id).toBeTruthy();
    expect(body.unionId).toBeTruthy();

    expect(await prisma.person.count()).toBe(3);
    expect(await prisma.tree.count()).toBe(1);

    const relations = await prisma.relation.findMany();
    expect(relations).toHaveLength(3);
    const types = relations.map((r) => r.type).sort();
    expect(types).toEqual(["PARENT_CHILD", "PARENT_CHILD", "UNION"]);

    const union = relations.find((r) => r.type === "UNION");
    const unionParticipations = await prisma.relationParticipation.findMany({
      where: { relationId: union?.id },
    });
    expect(unionParticipations.map((p) => p.role)).toEqual(["SPOUSE", "SPOUSE"]);
    expect(unionParticipations.map((p) => p.personId).sort()).toEqual(
      [body.parents.father.id, body.parents.mother.id].sort(),
    );

    const participations = await prisma.relationParticipation.findMany({
      orderBy: [{ relationId: "asc" }, { role: "asc" }],
    });
    const parentIds = participations
      .filter((p) => p.role === "PARENT")
      .map((p) => p.personId)
      .sort();
    expect(parentIds).toEqual(
      [body.parents.father.id, body.parents.mother.id].sort(),
    );
    expect(
      participations
        .filter((p) => p.role === "CHILD")
        .every((p) => p.personId === body.person.id),
    ).toBe(true);
  });

  it("crée la mère seule quand le père n'est pas fourni", async () => {
    const response = await createTree(
      authedRequest("http://localhost/api/v1/trees", token, {
        rootPerson,
        parents: {
          mother: {
            name: { givenNames: ["Charlotte"], surnameParts: ["Robert"] },
          },
        },
      }),
    );
    expect(response.status).toBe(201);
    expect(await prisma.person.count()).toBe(2);
    expect(await prisma.relation.count()).toBe(1);
  });

  it("rejette atomiquement une création dont un parent est invalide", async () => {
    const response = await createTree(
      authedRequest("http://localhost/api/v1/trees", token, {
        rootPerson,
        parents: {
          father: { name: { givenNames: ["Jean"], surnameParts: ["Martin"] } },
          mother: { name: { givenNames: [], surnameParts: [] } },
        },
      }),
    );
    expect(response.status).toBe(400);
    expect(await prisma.tree.count()).toBe(0);
    expect(await prisma.person.count()).toBe(0);
    expect(await prisma.relation.count()).toBe(0);
    expect(await prisma.membership.count()).toBe(0);
    expect(await prisma.change.count()).toBe(0);
  });

  it("rejette une structure parents invalide", async () => {
    const response = await createTree(
      authedRequest("http://localhost/api/v1/trees", token, {
        rootPerson,
        parents: "père",
      }),
    );
    expect(response.status).toBe(400);
    expect(await prisma.tree.count()).toBe(0);
  });

  it("rejette un parent dont l'enfant n'appartient pas à l'arbre", async () => {
    const tree = await createTestTree(userId);
    const response = await addParent(
      authedRequest(`http://localhost/api/v1/trees/${tree.id}/parents`, token, {
        childId: "personne-inconnue",
        person: { name: { givenNames: ["Jean"], surnameParts: ["Martin"] } },
      }),
      params(tree.id),
    );
    expect(response.status).toBe(404);
    expect(await prisma.relation.count()).toBe(0);
    expect(await prisma.person.count()).toBe(0);
  });
});