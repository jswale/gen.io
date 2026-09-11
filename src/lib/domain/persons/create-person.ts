// Service de création d'une personne avec ses faits de naissance/décès
// dans un arbre donné. Utilisé par la création de l'arbre souche (racine)
// et par l'ajout des parents (père/mère). Le statut de vie est dérivé de la
// présence d'un événement DEATH (jamais stocké).

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { createName } from "@/lib/domain/names/name";
import { serializeName } from "@/lib/domain/names/persist";
import { slugify, uniqueSlug } from "@/lib/domain/slugs/slug";
import { recordChange, CHANGE_ACTIONS } from "@/lib/audit/versioning";
import { OBJECT_TYPES } from "@/lib/domain/changes/change";
import { PLACE_TYPES } from "@/lib/domain/places/place";
import { eventsFromDraft, placesFromDraft } from "./facts";
import type { PersonDraft } from "./person-draft";
import type { Gender } from "./gender";

export type CreatedPerson = {
  id: string;
  slug: string;
  name: ReturnType<typeof createName>;
  gender: Gender;
  treeIds: string[];
};

/**
 * Crée le nom, les lieux, les événements (BIRTH/DEATH) et la personne dans
 * l'arbre. Retourne la personne sérialisée. `db` permet de jouer le service
 * à l'intérieur d'une transaction (création d'arbre avec parents).
 */
export async function createPersonFromDraft(
  treeId: string,
  draft: PersonDraft,
  actorId: string,
  db: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<CreatedPerson> {
  // Les lieux sont sans contrainte d'unicité : find-then-create idempotent.
  const placeNames = placesFromDraft(draft);
  const placeIds: Record<string, string> = {};
  for (const name of placeNames) {
    const existing = await db.place.findFirst({ where: { treeId, name } });
    const place =
      existing ??
      (await db.place.create({
        data: { treeId, name, type: PLACE_TYPES.CITY },
      }));
    placeIds[name] = place.id;
  }

  const name = createName(draft.name);
  const slug = await uniqueSlug(slugify(name.displayForm), async (candidate) => {
    const existing = await db.person.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    return existing !== null;
  });

  const person = await db.person.create({
    data: {
      name: serializeName(name),
      slug,
      gender: draft.gender,
      memberships: { create: [{ treeId }] },
    },
  });

  await recordChange(
    {
      treeId,
      objectType: OBJECT_TYPES.PERSON,
      objectId: person.id,
      action: CHANGE_ACTIONS.CREATE,
      actor: actorId,
      newValue: { name: serializeName(name), gender: draft.gender },
    },
    db,
  );

  for (const event of eventsFromDraft(draft, placeIds)) {
    await db.event.create({
      data: {
        treeId,
        type: event.type,
        date: event.date,
        placeId: event.placeId,
        participations: {
          create: [{ personId: person.id, role: "PRIMARY" }],
        },
      },
    });
  }

  return {
    id: person.id,
    slug: person.slug,
    name,
    gender: draft.gender,
    treeIds: [treeId],
  };
}