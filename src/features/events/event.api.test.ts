import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { GET, POST } from "@/app/api/v1/events/route";
import {
  GET as getEvent,
  PATCH,
  DELETE,
} from "@/app/api/v1/events/[id]/route";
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

async function seed() {
  const tree = await createTestTree(userId);
  const person = await prisma.person.create({
    data: {
      name: {
        givenNames: ["Jean"],
        surnameParts: ["Martin"],
        displayForm: "Jean Martin",
        normalized: "jean martin",
      },
      slug: `jean-martin-${Date.now()}`,
      memberships: { create: [{ treeId: tree.id }] },
    },
  });
  const place = await prisma.place.create({
    data: { treeId: tree.id, name: "Paris", type: "CITY" },
  });
  return { tree, person, place };
}

describe("API v1 — events", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
  });

  afterEach(async () => {
    await prisma.media.deleteMany();
    await prisma.relationParticipation.deleteMany();
    await prisma.relation.deleteMany();
    await prisma.eventParticipation.deleteMany();
    await prisma.event.deleteMany();
    await prisma.place.deleteMany();
    await prisma.membership.deleteMany();
    await prisma.person.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  it("crée une naissance avec une date partielle et un lieu", async () => {
    const { tree, person, place } = await seed();

    const response = await POST(
      authedRequest("http://localhost/api/v1/events", token, {
        treeId: tree.id,
        personId: person.id,
        type: "BIRTH",
        date: { start: { year: 1800 } },
        placeId: place.id,
      }),
    );
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      event: { type: string; date: { start: { year: number } } };
    };
    expect(body.event.type).toBe("BIRTH");
    expect(body.event.date.start.year).toBe(1800);
    expect(await prisma.event.count()).toBe(1);
    expect(await prisma.eventParticipation.count()).toBe(1);
  });

  it("crée un mariage avec deux participants", async () => {
    const { tree, person } = await seed();
    const spouse = await prisma.person.create({
      data: {
        name: {
          givenNames: ["Marie"],
          surnameParts: ["Durand"],
          displayForm: "Marie Durand",
          normalized: "marie durand",
        },
        slug: `marie-durand-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });

    const response = await POST(
      authedRequest("http://localhost/api/v1/events", token, {
        treeId: tree.id,
        personId: person.id,
        type: "MARRIAGE",
        date: { start: { year: 1820, month: 6 } },
        participants: [{ personId: spouse.id, role: "SPOUSE" }],
      }),
    );
    expect(response.status).toBe(201);
    expect(await prisma.eventParticipation.count()).toBe(2);

    // Le conjoint doit apparaître dans « Relations » (pas seulement comme
    // participant de l'événement) : une relation UNION doit être créée.
    const relations = await prisma.relation.findMany({
      where: { treeId: tree.id, type: "UNION" },
      include: { participations: true },
    });
    expect(relations).toHaveLength(1);
    const spouseIds = relations[0].participations.map((p) => p.personId).sort();
    expect(spouseIds).toEqual([person.id, spouse.id].sort());
  });

  it("ne duplique pas la relation UNION si le couple a déjà un fait de mariage", async () => {
    const { tree, person } = await seed();
    const spouse = await prisma.person.create({
      data: {
        name: {
          givenNames: ["Marie"],
          surnameParts: ["Durand"],
          displayForm: "Marie Durand",
          normalized: "marie durand",
        },
        slug: `marie-durand-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });

    await POST(
      authedRequest("http://localhost/api/v1/events", token, {
        treeId: tree.id,
        personId: person.id,
        type: "MARRIAGE",
        participants: [{ personId: spouse.id, role: "SPOUSE" }],
      }),
    );
    // Un second fait touchant le même couple (ex. un divorce) ne doit pas
    // créer une deuxième relation UNION.
    await POST(
      authedRequest("http://localhost/api/v1/events", token, {
        treeId: tree.id,
        personId: person.id,
        type: "DIVORCE",
        participants: [{ personId: spouse.id, role: "SPOUSE" }],
      }),
    );

    expect(await prisma.relation.count({ where: { treeId: tree.id, type: "UNION" } })).toBe(1);
  });

  it("crée un événement personnalisé avec un nom et une personne associée, sans créer de relation", async () => {
    const { tree, person } = await seed();
    const friend = await prisma.person.create({
      data: {
        name: {
          givenNames: ["Paul"],
          surnameParts: ["Petit"],
          displayForm: "Paul Petit",
          normalized: "paul petit",
        },
        slug: `paul-petit-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });

    const response = await POST(
      authedRequest("http://localhost/api/v1/events", token, {
        treeId: tree.id,
        personId: person.id,
        type: "CUSTOM_EVENT",
        title: "Départ à la retraite",
        participants: [{ personId: friend.id, role: "OTHER" }],
      }),
    );
    expect(response.status).toBe(201);

    const body = (await response.json()) as { event: { title?: string } };
    expect(body.event.title).toBe("Départ à la retraite");
    expect(await prisma.relation.count({ where: { treeId: tree.id } })).toBe(0);
  });

  it("rejette un participant hors arbre", async () => {
    const { tree, person } = await seed();
    const outsider = await prisma.person.create({
      data: {
        name: {
          givenNames: ["X"],
          surnameParts: ["Y"],
          displayForm: "X Y",
          normalized: "x y",
        },
        slug: `x-y-${Date.now()}`,
      },
    });

    const response = await POST(
      authedRequest("http://localhost/api/v1/events", token, {
        treeId: tree.id,
        personId: person.id,
        type: "BIRTH",
        participants: [{ personId: outsider.id, role: "WITNESS" }],
      }),
    );
    expect(response.status).toBe(400);
    expect(await prisma.event.count()).toBe(0);
  });

  it("rejette une date invalide", async () => {
    const { tree, person } = await seed();

    const response = await POST(
      authedRequest("http://localhost/api/v1/events", token, {
        treeId: tree.id,
        personId: person.id,
        type: "BIRTH",
        date: { start: { year: "x" } },
      }),
    );
    expect(response.status).toBe(400);
  });

  it("liste les événements d'un arbre", async () => {
    const { tree, person } = await seed();
    await prisma.event.create({
      data: {
        treeId: tree.id,
        type: "BIRTH",
        date: { start: { year: 1800 } },
        participations: { create: [{ personId: person.id, role: "PRIMARY" }] },
      },
    });

    const response = await GET(
      authedGet(`http://localhost/api/v1/events?treeId=${tree.id}`, token),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { events: unknown[] };
    expect(body.events).toHaveLength(1);
  });

  it("renvoie 404 pour un événement inconnu et supprime un événement", async () => {
    const { tree, person } = await seed();
    const event = await prisma.event.create({
      data: {
        treeId: tree.id,
        type: "BIRTH",
        participations: { create: [{ personId: person.id, role: "PRIMARY" }] },
      },
    });

    const notFound = await getEvent(
      authedGet("http://localhost/api/v1/events/inconnu", token),
      params("inconnu"),
    );
    expect(notFound.status).toBe(404);

    const deleted = await DELETE(
      authedGet("http://localhost/api/v1/events/" + event.id, token),
      params(event.id),
    );
    expect(deleted.status).toBe(200);
    expect(await prisma.event.count()).toBe(0);
    expect(await prisma.eventParticipation.count()).toBe(0);
  });

  it("supprime aussi les fichiers multimédias attachés en supprimant un fait", async () => {
    const { tree, person } = await seed();
    const event = await prisma.event.create({
      data: {
        treeId: tree.id,
        type: "BIRTH",
        participations: { create: [{ personId: person.id, role: "PRIMARY" }] },
      },
    });
    const media = await prisma.media.create({
      data: {
        treeId: tree.id,
        personId: person.id,
        eventId: event.id,
        type: "PHOTO",
        filename: "photo.jpg",
        mimeType: "image/jpeg",
        size: 5,
        checksum: "abc",
        storageReference: "test-ref-event-delete",
      },
    });
    await prisma.person.update({ where: { id: person.id }, data: { portraitMediaId: media.id } });

    const deleted = await DELETE(
      authedGet("http://localhost/api/v1/events/" + event.id, token),
      params(event.id),
    );
    expect(deleted.status).toBe(200);
    expect(await prisma.media.count()).toBe(0);
    const updatedPerson = await prisma.person.findUnique({ where: { id: person.id } });
    expect(updatedPerson?.portraitMediaId).toBeNull();
  });

  it("modifie le type, la date, le lieu et la description d'un fait existant", async () => {
    const { tree, person, place } = await seed();
    const event = await prisma.event.create({
      data: {
        treeId: tree.id,
        type: "BIRTH",
        date: { start: { year: 1928 } },
        participations: { create: [{ personId: person.id, role: "PRIMARY" }] },
      },
    });

    const response = await PATCH(
      authedRequest(
        `http://localhost/api/v1/events/${event.id}`,
        token,
        {
          type: "BAPTISM",
          date: { start: { year: 1928, month: 6, day: 1 } },
          placeId: place.id,
          description: "Baptisé en l'église Saint-Martin.",
        },
        "PATCH",
      ),
      params(event.id),
    );
    expect(response.status).toBe(200);

    const updated = await prisma.event.findUnique({ where: { id: event.id } });
    expect(updated?.type).toBe("BAPTISM");
    expect(updated?.date).toEqual({ start: { year: 1928, month: 6, day: 1 } });
    expect(updated?.placeId).toBe(place.id);
    expect(updated?.description).toBe("Baptisé en l'église Saint-Martin.");
  });

  it("ajoute une relation UNION en modifiant un fait pour lui donner un conjoint", async () => {
    const { tree, person } = await seed();
    const spouse = await prisma.person.create({
      data: {
        name: {
          givenNames: ["Marie"],
          surnameParts: ["Durand"],
          displayForm: "Marie Durand",
          normalized: "marie durand",
        },
        slug: `marie-durand-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });
    const event = await prisma.event.create({
      data: {
        treeId: tree.id,
        type: "MARRIAGE",
        participations: { create: [{ personId: person.id, role: "PRIMARY" }] },
      },
    });

    const response = await PATCH(
      authedRequest(
        `http://localhost/api/v1/events/${event.id}`,
        token,
        { type: "MARRIAGE", participants: [{ personId: spouse.id, role: "SPOUSE" }] },
        "PATCH",
      ),
      params(event.id),
    );
    expect(response.status).toBe(200);

    expect(await prisma.eventParticipation.count({ where: { eventId: event.id } })).toBe(2);
    const relations = await prisma.relation.findMany({
      where: { treeId: tree.id, type: "UNION" },
      include: { participations: true },
    });
    expect(relations).toHaveLength(1);
  });

  it("retire le participant non-primaire quand participants: [] est envoyé", async () => {
    const { tree, person } = await seed();
    const spouse = await prisma.person.create({
      data: {
        name: {
          givenNames: ["Marie"],
          surnameParts: ["Durand"],
          displayForm: "Marie Durand",
          normalized: "marie durand",
        },
        slug: `marie-durand-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });
    const event = await prisma.event.create({
      data: {
        treeId: tree.id,
        type: "MARRIAGE",
        participations: {
          create: [
            { personId: person.id, role: "PRIMARY" },
            { personId: spouse.id, role: "SPOUSE" },
          ],
        },
      },
    });

    const response = await PATCH(
      authedRequest(
        `http://localhost/api/v1/events/${event.id}`,
        token,
        { type: "MARRIAGE", participants: [] },
        "PATCH",
      ),
      params(event.id),
    );
    expect(response.status).toBe(200);

    const remaining = await prisma.eventParticipation.findMany({ where: { eventId: event.id } });
    expect(remaining).toHaveLength(1);
    expect(remaining[0].role).toBe("PRIMARY");
  });

  it("efface la date d'un fait quand date: null est envoyé", async () => {
    const { tree, person } = await seed();
    const event = await prisma.event.create({
      data: {
        treeId: tree.id,
        type: "BIRTH",
        date: { start: { year: 1928 } },
        participations: { create: [{ personId: person.id, role: "PRIMARY" }] },
      },
    });

    const response = await PATCH(
      authedRequest(
        `http://localhost/api/v1/events/${event.id}`,
        token,
        { type: "BIRTH", date: null },
        "PATCH",
      ),
      params(event.id),
    );
    expect(response.status).toBe(200);

    const updated = await prisma.event.findUnique({ where: { id: event.id } });
    expect(updated?.date).toBeNull();
  });

  it("renvoie 404 en modifiant un événement inconnu", async () => {
    const response = await PATCH(
      authedRequest("http://localhost/api/v1/events/inconnu", token, { type: "BIRTH" }, "PATCH"),
      params("inconnu"),
    );
    expect(response.status).toBe(404);
  });
});