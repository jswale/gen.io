import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { GET, POST } from "@/app/api/v1/events/route";
import {
  GET as getEvent,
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
        date: { start: { year: 1800, approximate: true } },
        placeId: place.id,
      }),
    );
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      event: { type: string; date: { start: { year: number; approximate?: boolean } } };
    };
    expect(body.event.type).toBe("BIRTH");
    expect(body.event.date.start.year).toBe(1800);
    expect(body.event.date.start.approximate).toBe(true);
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
});