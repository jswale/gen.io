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
    await prisma.media.deleteMany();
    await prisma.eventParticipation.deleteMany();
    await prisma.event.deleteMany();
    await prisma.place.deleteMany();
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

  it("enrichit la personne de ses date/lieu de naissance-décès (popup généalogique)", async () => {
    const tree = await createTestTree(userId);
    const person = await prisma.person.create({
      data: {
        name: { givenNames: ["Jeanne"], surnameParts: ["DUMONT"], displayForm: "Jeanne DUMONT", normalized: "jeanne dumont" },
        slug: `jeanne-dumont-${Date.now()}`,
        gender: "FEMALE",
        memberships: { create: [{ treeId: tree.id }] },
      },
    });
    const place = await prisma.place.create({
      data: { treeId: tree.id, name: "Paris", type: "CITY" },
    });
    await prisma.event.create({
      data: {
        treeId: tree.id,
        type: "BIRTH",
        date: { start: { year: 1900 } },
        placeId: place.id,
        participations: { create: [{ personId: person.id, role: "PRIMARY" }] },
      },
    });
    // Une photo ajoutée (ex. sur un fait) ne doit pas devenir la photo de
    // profil automatiquement — seul un choix explicite le fait (voir le test
    // suivant, via PATCH portraitMediaId).
    await prisma.media.create({
      data: {
        treeId: tree.id,
        personId: person.id,
        type: "PHOTO",
        filename: "jeanne.jpg",
        mimeType: "image/jpeg",
        size: 100,
        checksum: "abc",
        storageReference: "jeanne.jpg",
      },
    });

    const response = await getPerson(
      authedGet("http://localhost/api/v1/persons/" + person.id, token),
      params(person.id),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      person: {
        gender: string;
        living: boolean;
        birth?: { date?: unknown; place?: string };
        death?: unknown;
        photoMediaId?: string;
      };
    };
    expect(body.person.gender).toBe("FEMALE");
    expect(body.person.living).toBe(true);
    expect(body.person.death).toBeUndefined();
    expect(body.person.birth?.place).toBe("Paris");
    expect(body.person.birth?.date).toEqual({ start: { year: 1900 } });
    expect(body.person.photoMediaId).toBeUndefined();
  });

  it("expose la photo de profil choisie explicitement via portraitMediaId", async () => {
    const tree = await createTestTree(userId);
    const person = await prisma.person.create({
      data: {
        name: { givenNames: ["Jeanne"], surnameParts: ["DUMONT"], displayForm: "Jeanne DUMONT", normalized: "jeanne dumont" },
        slug: `jeanne-dumont-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });
    const media = await prisma.media.create({
      data: {
        treeId: tree.id,
        personId: person.id,
        type: "PHOTO",
        filename: "jeanne.jpg",
        mimeType: "image/jpeg",
        size: 100,
        checksum: "abc",
        storageReference: "jeanne.jpg",
      },
    });

    const patchResponse = await PATCH(
      authedRequest(
        "http://localhost/api/v1/persons/" + person.id,
        token,
        { portraitMediaId: media.id },
        "PATCH",
      ),
      params(person.id),
    );
    expect(patchResponse.status).toBe(200);

    const response = await getPerson(
      authedGet("http://localhost/api/v1/persons/" + person.id, token),
      params(person.id),
    );
    const body = (await response.json()) as { person: { photoMediaId?: string } };
    expect(body.person.photoMediaId).toBe(media.id);
  });

  it("rejette une photo de profil qui n'appartient pas à l'arbre", async () => {
    const tree = await createTestTree(userId);
    const otherTree = await createTestTree(userId);
    const person = await prisma.person.create({
      data: {
        name: { givenNames: ["Jeanne"], surnameParts: ["DUMONT"], displayForm: "Jeanne DUMONT", normalized: "jeanne dumont" },
        slug: `jeanne-dumont-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });
    const foreignMedia = await prisma.media.create({
      data: {
        treeId: otherTree.id,
        type: "PHOTO",
        filename: "autre.jpg",
        mimeType: "image/jpeg",
        size: 100,
        checksum: "def",
        storageReference: "autre.jpg",
      },
    });

    const response = await PATCH(
      authedRequest(
        "http://localhost/api/v1/persons/" + person.id,
        token,
        { portraitMediaId: foreignMedia.id },
        "PATCH",
      ),
      params(person.id),
    );
    expect(response.status).toBe(400);
  });

  it("indique une personne comme non vivante quand un événement de décès existe", async () => {
    const tree = await createTestTree(userId);
    const person = await prisma.person.create({
      data: {
        name: { givenNames: ["Jean"], surnameParts: ["MARTIN"], displayForm: "Jean MARTIN", normalized: "jean martin" },
        slug: `jean-martin-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });
    await prisma.event.create({
      data: {
        treeId: tree.id,
        type: "DEATH",
        date: { start: { year: 1980 } },
        participations: { create: [{ personId: person.id, role: "PRIMARY" }] },
      },
    });

    const response = await getPerson(
      authedGet("http://localhost/api/v1/persons/" + person.id, token),
      params(person.id),
    );
    const body = (await response.json()) as { person: { living: boolean; death?: { date?: unknown } } };
    expect(body.person.living).toBe(false);
    expect(body.person.death?.date).toEqual({ start: { year: 1980 } });
  });

  it("modifie le genre et crée l'événement de naissance via PATCH (modification rapide)", async () => {
    const tree = await createTestTree(userId);
    const person = await prisma.person.create({
      data: {
        name: { givenNames: ["Jean"], surnameParts: ["MARTIN"], displayForm: "Jean MARTIN", normalized: "jean martin" },
        slug: `jean-martin-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });

    const response = await PATCH(
      authedRequest(
        "http://localhost/api/v1/persons/" + person.id,
        token,
        {
          name: { givenNames: ["Jean"], surnameParts: ["Martin"] },
          gender: "MALE",
          birthDate: { start: { year: 1950 } },
          birthPlace: "Lyon",
        },
        "PATCH",
      ),
      params(person.id),
    );
    expect(response.status).toBe(200);

    const updated = await prisma.person.findUnique({ where: { id: person.id } });
    expect(updated?.gender).toBe("MALE");

    const detail = await getPerson(
      authedGet("http://localhost/api/v1/persons/" + person.id, token),
      params(person.id),
    );
    const body = (await detail.json()) as {
      person: { birth?: { date?: unknown; place?: string } };
    };
    expect(body.person.birth?.date).toEqual({ start: { year: 1950 } });
    expect(body.person.birth?.place).toBe("Lyon");
  });

  it("met à jour un événement de naissance déjà existant plutôt que d'en empiler un nouveau", async () => {
    const tree = await createTestTree(userId);
    const person = await prisma.person.create({
      data: {
        name: { givenNames: ["Jean"], surnameParts: ["MARTIN"], displayForm: "Jean MARTIN", normalized: "jean martin" },
        slug: `jean-martin-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });
    await prisma.event.create({
      data: {
        treeId: tree.id,
        type: "BIRTH",
        date: { start: { year: 1950 } },
        participations: { create: [{ personId: person.id, role: "PRIMARY" }] },
      },
    });

    await PATCH(
      authedRequest(
        "http://localhost/api/v1/persons/" + person.id,
        token,
        {
          name: { givenNames: ["Jean"], surnameParts: ["Martin"] },
          birthDate: { start: { year: 1951 } },
        },
        "PATCH",
      ),
      params(person.id),
    );

    expect(await prisma.event.count({ where: { type: "BIRTH", treeId: tree.id } })).toBe(1);
    const event = await prisma.event.findFirst({ where: { type: "BIRTH", treeId: tree.id } });
    expect(event?.date).toEqual({ start: { year: 1951 } });
  });

  it("supprime l'événement de décès quand la date et le lieu sont effacés", async () => {
    const tree = await createTestTree(userId);
    const person = await prisma.person.create({
      data: {
        name: { givenNames: ["Jean"], surnameParts: ["MARTIN"], displayForm: "Jean MARTIN", normalized: "jean martin" },
        slug: `jean-martin-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });
    await prisma.event.create({
      data: {
        treeId: tree.id,
        type: "DEATH",
        date: { start: { year: 1980 } },
        participations: { create: [{ personId: person.id, role: "PRIMARY" }] },
      },
    });

    await PATCH(
      authedRequest(
        "http://localhost/api/v1/persons/" + person.id,
        token,
        {
          name: { givenNames: ["Jean"], surnameParts: ["Martin"] },
          deathDate: null,
          deathPlace: "",
        },
        "PATCH",
      ),
      params(person.id),
    );

    expect(await prisma.event.count({ where: { type: "DEATH", treeId: tree.id } })).toBe(0);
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