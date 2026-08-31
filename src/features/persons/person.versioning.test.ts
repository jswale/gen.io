import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { POST as createPerson } from "@/app/api/v1/persons/route";
import { PATCH } from "@/app/api/v1/persons/[id]/route";
import { GET as getChanges } from "@/app/api/v1/persons/[id]/changes/route";
import { POST as restorePerson } from "@/app/api/v1/persons/[id]/restore/route";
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

describe("Versionnement des personnes", () => {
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

  async function seedPerson() {
    const tree = await createTestTree(userId);
    const created = await createPerson(
      authedRequest("http://localhost/api/v1/persons", token, {
        treeId: tree.id,
        name: { givenNames: ["Jean"], surnameParts: ["Martin"] },
      }),
    );
    const body = (await created.json()) as {
      person: { id: string; name: { displayForm: string } };
    };
    return { treeId: tree.id, personId: body.person.id };
  }

  it("crée un Change CREATE puis UPDATE à chaque mutation", async () => {
    const { treeId, personId } = await seedPerson();

    const changes = await prisma.change.findMany({
      where: { objectType: "PERSON", objectId: personId },
      orderBy: { createdAt: "asc" },
    });
    expect(changes).toHaveLength(1);
    expect(changes[0].action).toBe("CREATE");
    expect(changes[0].treeId).toBe(treeId);

    const response = await PATCH(
      authedRequest(
        "http://localhost/api/v1/persons/" + personId,
        token,
        { name: { givenNames: ["Jean", "Pierre"], surnameParts: ["Martin"] } },
        "PATCH",
      ),
      params(personId),
    );
    expect(response.status).toBe(200);

    const after = await prisma.change.findMany({
      where: { objectType: "PERSON", objectId: personId },
      orderBy: { createdAt: "asc" },
    });
    expect(after.map((c) => c.action)).toEqual(["CREATE", "UPDATE"]);
  });

  it("expose l'historique avec les valeurs précédente et nouvelle", async () => {
    const { personId } = await seedPerson();

    await PATCH(
      authedRequest(
        "http://localhost/api/v1/persons/" + personId,
        token,
        { name: { givenNames: ["Jean", "Pierre"], surnameParts: ["Martin"] } },
        "PATCH",
      ),
      params(personId),
    );

    const response = await getChanges(
      authedGet(
        "http://localhost/api/v1/persons/" + personId + "/changes",
        token,
      ),
      params(personId),
    );
    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      changes: {
        action: string;
        previousName: { displayForm: string } | undefined;
        newName: { displayForm: string } | undefined;
      }[];
    };
    expect(body.changes).toHaveLength(2);
    expect(body.changes[0].action).toBe("UPDATE");
    expect(body.changes[0].previousName?.displayForm).toBe("Jean Martin");
    expect(body.changes[0].newName?.displayForm).toBe("Jean Pierre Martin");
  });

  it("restaure la version précédente et enregistre un Change RESTORE", async () => {
    const { personId } = await seedPerson();

    await PATCH(
      authedRequest(
        "http://localhost/api/v1/persons/" + personId,
        token,
        { name: { givenNames: ["Jean", "Pierre"], surnameParts: ["Martin"] } },
        "PATCH",
      ),
      params(personId),
    );

    const response = await restorePerson(
      authedGet(
        "http://localhost/api/v1/persons/" + personId + "/restore",
        token,
      ),
      params(personId),
    );
    expect(response.status).toBe(200);

    const restored = await prisma.person.findUnique({ where: { id: personId } });
    const { parseName } = await import("@/lib/domain/names/persist");
    expect(parseName(restored!.name).displayForm).toBe("Jean Martin");

    const changes = await prisma.change.findMany({
      where: { objectType: "PERSON", objectId: personId },
      orderBy: { createdAt: "asc" },
    });
    expect(changes.map((c) => c.action)).toEqual(["CREATE", "UPDATE", "RESTORE"]);
  });
});