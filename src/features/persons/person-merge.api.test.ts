import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { GET, POST } from "@/app/api/v1/persons/[id]/merge/route";
import { createTestTree, createTestUser, authedGet, authedRequest } from "@/test/auth-helper";
import { createName } from "@/lib/domain/names/name";
import { serializeName } from "@/lib/domain/names/persist";

let token = "";
let userId = "";
let treeId = "";

const KEEP_ALL = { name: "keep", gender: "keep", birth: "keep", death: "keep", portrait: "keep" } as const;
const OTHER_ALL = { name: "other", gender: "other", birth: "other", death: "other", portrait: "other" } as const;

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

async function person(given: string, surname: string, gender = "UNKNOWN") {
  const created = await prisma.person.create({
    data: {
      name: serializeName(createName({ givenNames: [given], surnameParts: [surname] })),
      slug: `${given}-${surname}-${Math.random().toString(36).slice(2, 8)}`.toLowerCase(),
      gender,
      memberships: { create: [{ treeId }] },
    },
  });
  return created;
}

async function event(personId: string, type: string, year: number, placeName?: string) {
  const place = placeName
    ? await prisma.place.create({ data: { treeId, name: placeName, type: "CITY" } })
    : null;
  return prisma.event.create({
    data: {
      treeId,
      type,
      date: { start: { year } },
      placeId: place?.id,
      participations: { create: [{ personId, role: "PRIMARY" }] },
    },
  });
}

async function family(parentIds: string[], childIds: string[]) {
  return prisma.relation.create({
    data: {
      treeId,
      type: "PARENT_CHILD",
      certainty: "HIGH",
      participations: {
        create: [
          ...parentIds.map((personId) => ({ personId, role: "PARENT" })),
          ...childIds.map((personId) => ({ personId, role: "CHILD" })),
        ],
      },
    },
  });
}

async function union(a: string, b: string) {
  return prisma.relation.create({
    data: {
      treeId,
      type: "UNION",
      certainty: "HIGH",
      participations: {
        create: [
          { personId: a, role: "SPOUSE", sequence: 1 },
          { personId: b, role: "SPOUSE", sequence: 2 },
        ],
      },
    },
  });
}

function merge(keepId: string, otherId: string, choices: object = KEEP_ALL, authToken = token) {
  return POST(
    authedRequest(`http://localhost/api/v1/persons/${keepId}/merge`, authToken, { otherId, choices }),
    params(keepId),
  );
}

describe("API v1 — fusion de personnes", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
    treeId = (await createTestTree(userId)).id;
  });

  afterEach(async () => {
    await prisma.media.deleteMany();
    await prisma.eventParticipation.deleteMany();
    await prisma.event.deleteMany();
    await prisma.place.deleteMany();
    await prisma.relation.deleteMany();
    await prisma.change.deleteMany();
    await prisma.membership.deleteMany();
    await prisma.person.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  it("renvoie un aperçu comparatif avec les proches de chaque fiche", async () => {
    const keep = await person("Marie", "Martin");
    const other = await person("Marie", "Martin");
    const child = await person("Paul", "Martin");
    await family([other.id], [child.id]);
    await event(other.id, "BIRTH", 1900, "Lyon");

    const response = await GET(
      authedGet(`http://localhost/api/v1/persons/${keep.id}/merge?otherId=${other.id}`, token),
      params(keep.id),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.keep.relatives.children).toEqual([]);
    expect(body.other.relatives.children).toEqual(["Paul Martin"]);
    expect(body.other.birth.place).toBe("Lyon");
  });

  it("refuse la fusion d'une personne avec elle-même ou d'un autre arbre", async () => {
    const keep = await person("Marie", "Martin");
    expect((await merge(keep.id, keep.id)).status).toBe(400);

    const otherTree = await createTestTree(userId);
    const stranger = await prisma.person.create({
      data: {
        name: serializeName(createName({ givenNames: ["Zoé"], surnameParts: ["Autre"] })),
        slug: `zoe-autre-${Math.random().toString(36).slice(2, 8)}`,
        memberships: { create: [{ treeId: otherTree.id }] },
      },
    });
    expect((await merge(keep.id, stranger.id)).status).toBe(400);
  });

  it("refuse un rôle sans droit de suppression", async () => {
    const contributor = await createTestUser();
    await prisma.treeMember.create({ data: { treeId, userId: contributor.user.id, role: "CONTRIBUTOR" } });
    const keep = await person("Marie", "Martin");
    const other = await person("Marie", "Martin");
    expect((await merge(keep.id, other.id, KEEP_ALL, contributor.token)).status).toBe(403);
    expect((await prisma.person.findUnique({ where: { id: other.id } }))?.status).toBe("ACTIVE");
  });

  it("applique les choix champ par champ et supprime la fiche fusionnée", async () => {
    const keep = await person("Marie", "Martin", "FEMALE");
    const other = await person("Marie-Jeanne", "Martin-Dupont", "UNKNOWN");
    const keepBirth = await event(keep.id, "BIRTH", 1900, "Lyon");
    const otherBirth = await event(other.id, "BIRTH", 1901, "Paris");
    await event(keep.id, "DEATH", 1980);

    const response = await merge(keep.id, other.id, { ...KEEP_ALL, name: "other", birth: "other" });
    expect(response.status).toBe(200);

    const merged = await prisma.person.findUnique({ where: { id: keep.id } });
    expect(JSON.stringify(merged?.name)).toContain("Marie-Jeanne");
    expect(merged?.gender).toBe("FEMALE"); // « inconnu » n'écrase jamais une valeur
    expect((await prisma.person.findUnique({ where: { id: other.id } }))?.status).toBe("DELETED");

    expect(await prisma.event.findUnique({ where: { id: keepBirth.id } })).toBeNull();
    const kept = await prisma.event.findUnique({
      where: { id: otherBirth.id },
      include: { participations: true, place: true },
    });
    expect(kept?.place?.name).toBe("Paris");
    expect(kept?.participations.map((p) => p.personId)).toEqual([keep.id]);
    // La naissance choisie doit désormais appartenir à la personne conservée.
    const births = await prisma.event.findMany({
      where: { type: "BIRTH", participations: { some: { personId: keep.id } } },
    });
    expect(births.map((b) => b.id)).toEqual([otherBirth.id]);
  });

  it("complète les champs vides avec ceux de l'autre fiche", async () => {
    const keep = await person("Marie", "Martin");
    const other = await person("Marie", "Martin", "FEMALE");
    await event(other.id, "DEATH", 1990);

    await merge(keep.id, other.id, KEEP_ALL);

    expect((await prisma.person.findUnique({ where: { id: keep.id } }))?.gender).toBe("FEMALE");
    const deaths = await prisma.event.findMany({
      where: { type: "DEATH", participations: { some: { personId: keep.id } } },
    });
    expect(deaths).toHaveLength(1);
  });

  it("rattache enfants, conjoints et parents à la personne conservée", async () => {
    const keep = await person("Jean", "Martin", "MALE");
    const other = await person("Jean", "Martin", "MALE");
    const spouse = await person("Anne", "Durand");
    const childA = await person("Paul", "Martin");
    const father = await person("Louis", "Martin");
    await union(other.id, spouse.id);
    await family([other.id, spouse.id], [childA.id]);
    await family([father.id], [other.id]);

    expect((await merge(keep.id, other.id)).status).toBe(200);

    const relations = await prisma.relation.findMany({ include: { participations: true } });
    const roleOf = (relationType: string, role: string) =>
      relations
        .filter((r) => r.type === relationType)
        .flatMap((r) => r.participations.filter((p) => p.role === role).map((p) => p.personId));
    expect(roleOf("UNION", "SPOUSE").sort()).toEqual([keep.id, spouse.id].sort());
    expect(roleOf("PARENT_CHILD", "PARENT").sort()).toEqual([keep.id, spouse.id, father.id].sort());
    expect(roleOf("PARENT_CHILD", "CHILD").sort()).toEqual([childA.id, keep.id].sort());
    expect(relations.flatMap((r) => r.participations).some((p) => p.personId === other.id)).toBe(false);
  });

  it("fusionne les unions et familles devenues identiques (enfants réunis)", async () => {
    const keep = await person("Jean", "Martin", "MALE");
    const other = await person("Jean", "Martin", "MALE");
    const spouse = await person("Anne", "Durand");
    const childA = await person("Paul", "Martin");
    const childB = await person("Léa", "Martin");
    await union(keep.id, spouse.id);
    await union(other.id, spouse.id);
    await family([keep.id, spouse.id], [childA.id]);
    await family([other.id, spouse.id], [childB.id]);

    expect((await merge(keep.id, other.id)).status).toBe(200);

    const unions = await prisma.relation.findMany({ where: { type: "UNION" } });
    expect(unions).toHaveLength(1);
    const families = await prisma.relation.findMany({
      where: { type: "PARENT_CHILD" },
      include: { participations: true },
    });
    expect(families).toHaveLength(1);
    expect(
      families[0].participations.filter((p) => p.role === "CHILD").map((p) => p.personId).sort(),
    ).toEqual([childA.id, childB.id].sort());
  });

  it("supprime l'union devenue absurde entre les deux doublons", async () => {
    const keep = await person("Jean", "Martin");
    const other = await person("Jean", "Martin");
    await union(keep.id, other.id);

    expect((await merge(keep.id, other.id)).status).toBe(200);
    expect(await prisma.relation.count()).toBe(0);
  });

  it("transfère les faits de la fiche fusionnée", async () => {
    const keep = await person("Jean", "Martin");
    const other = await person("Jean", "Martin");
    await event(keep.id, "RESIDENCE", 1920, "Lyon");
    const duplicateResidence = await event(other.id, "RESIDENCE", 1920, "Lyon");
    const occupation = await event(other.id, "OCCUPATION", 1930);

    await merge(keep.id, other.id);

    const events = await prisma.event.findMany({
      where: { participations: { some: { personId: keep.id } } },
    });
    // Le lieu est créé deux fois (deux `Place`) : les faits diffèrent, les deux restent.
    expect(events.map((e) => e.id)).toContain(occupation.id);
    expect(events.map((e) => e.id)).toContain(duplicateResidence.id);
  });

  it("déduplique un fait strictement identique (même lieu)", async () => {
    const keep = await person("Jean", "Martin");
    const other = await person("Jean", "Martin");
    const place = await prisma.place.create({ data: { treeId, name: "Lyon", type: "CITY" } });
    const make = (personId: string) =>
      prisma.event.create({
        data: {
          treeId,
          type: "RESIDENCE",
          date: { start: { year: 1920 } },
          placeId: place.id,
          participations: { create: [{ personId, role: "PRIMARY" }] },
        },
      });
    await make(keep.id);
    await make(other.id);

    await merge(keep.id, other.id);

    expect(await prisma.event.count({ where: { type: "RESIDENCE" } })).toBe(1);
  });

  it("transfère médias, assertions et personne centrale de l'arbre", async () => {
    const keep = await person("Jean", "Martin");
    const other = await person("Jean", "Martin");
    await prisma.tree.update({ where: { id: treeId }, data: { rootPersonId: other.id } });
    const media = await prisma.media.create({
      data: {
        treeId,
        personId: other.id,
        type: "PHOTO",
        filename: "a.jpg",
        mimeType: "image/jpeg",
        size: 1,
        checksum: "x",
        storageReference: "a.jpg",
      },
    });
    await prisma.person.update({ where: { id: other.id }, data: { portraitMediaId: media.id } });

    await merge(keep.id, other.id, { ...KEEP_ALL, portrait: "other" });

    const moved = await prisma.media.findUnique({ where: { id: media.id } });
    expect(moved?.personId).toBe(keep.id);
    expect((await prisma.person.findUnique({ where: { id: keep.id } }))?.portraitMediaId).toBe(media.id);
    expect((await prisma.tree.findUnique({ where: { id: treeId } }))?.rootPersonId).toBe(keep.id);
  });

  it("consigne la fusion dans l'historique des deux fiches", async () => {
    const keep = await person("Jean", "Martin");
    const other = await person("Jean", "Martin");
    await merge(keep.id, other.id, OTHER_ALL);

    const changes = await prisma.change.findMany({ where: { objectType: "PERSON" } });
    expect(changes.map((c) => `${c.objectId}:${c.action}`).sort()).toEqual(
      [`${keep.id}:UPDATE`, `${other.id}:DELETE`].sort(),
    );
  });

  it("rejette des choix incomplets", async () => {
    const keep = await person("Jean", "Martin");
    const other = await person("Jean", "Martin");
    expect((await merge(keep.id, other.id, { name: "keep" })).status).toBe(400);
  });
});
