// Fusion de deux fiches en doublon (une personne « conservée » absorbe une
// personne « fusionnée »). Toute la logique est ici, hors route API, pour
// rester testable : aperçu comparatif (`loadMergePreview`) et exécution
// transactionnelle (`mergePersons`).
//
// Règles :
// - les champs en conflit (nom, genre, naissance, décès, photo de profil) sont
//   tranchés par l'utilisateur (`MergeChoices`) ; un champ vide d'un côté est
//   toujours complété par l'autre, rien n'est perdu par défaut ;
// - tout le reste (faits, relations, conjoints, enfants, parents, médias,
//   assertions, commentaires) est rattaché à la personne conservée ; les
//   doublons qui en résultent (même union, même famille, même fait) sont
//   fusionnés ;
// - la personne fusionnée est supprimée logiquement (status DELETED).

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { recordChange } from "@/lib/audit/versioning";
import { CHANGE_ACTIONS, OBJECT_TYPES } from "@/lib/domain/changes/change";
import { parseName } from "@/lib/domain/names/persist";
import { isDateRange, type DateRange } from "@/lib/domain/dates/date";
import { EVENT_TYPES } from "@/lib/domain/events/event";
import { RELATION_TYPES, RELATION_ROLES } from "@/lib/domain/relations/relation";

export const MERGE_FIELDS = ["name", "gender", "birth", "death", "portrait"] as const;
export type MergeField = (typeof MERGE_FIELDS)[number];
export type MergeSide = "keep" | "other";
export type MergeChoices = Record<MergeField, MergeSide>;

export function parseMergeChoices(value: unknown): MergeChoices | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const choices = {} as MergeChoices;
  for (const field of MERGE_FIELDS) {
    const side = record[field];
    if (side !== "keep" && side !== "other") return null;
    choices[field] = side;
  }
  return choices;
}

export type MergePersonSummary = {
  id: string;
  slug: string;
  displayForm: string;
  gender: string;
  birth?: { date?: DateRange; place?: string };
  death?: { date?: DateRange; place?: string };
  hasPortrait: boolean;
  relatives: { parents: string[]; spouses: string[]; children: string[] };
  eventCount: number;
  mediaCount: number;
};

export type MergePreview = { keep: MergePersonSummary; other: MergePersonSummary };

export type MergeResult =
  | { ok: true; keepId: string }
  | { ok: false; status: number; error: string };

/** Arbre dans lequel s'opère la fusion : celui de la personne conservée, à
 * condition que l'autre personne en fasse aussi partie. */
export async function resolveMergeTree(
  keepId: string,
  otherId: string,
): Promise<{ ok: true; treeId: string } | { ok: false; status: number; error: string }> {
  if (keepId === otherId) {
    return { ok: false, status: 400, error: "Impossible de fusionner une personne avec elle-même." };
  }
  const [keep, other] = await Promise.all([
    prisma.person.findUnique({ where: { id: keepId }, include: { memberships: true } }),
    prisma.person.findUnique({ where: { id: otherId }, include: { memberships: true } }),
  ]);
  if (!keep || keep.status !== "ACTIVE") {
    return { ok: false, status: 404, error: "Personne introuvable." };
  }
  if (!other || other.status !== "ACTIVE") {
    return { ok: false, status: 404, error: "Personne à fusionner introuvable." };
  }
  const otherTrees = new Set(other.memberships.map((m) => m.treeId));
  const treeId = keep.memberships.map((m) => m.treeId).find((id) => otherTrees.has(id));
  if (!treeId) {
    return { ok: false, status: 400, error: "Les deux personnes doivent appartenir au même arbre." };
  }
  return { ok: true, treeId };
}

async function summarize(personId: string): Promise<MergePersonSummary | null> {
  const person = await prisma.person.findUnique({
    where: { id: personId },
    include: {
      eventParticipations: { include: { event: { include: { place: true } } } },
      participations: {
        include: { relation: { include: { participations: { include: { person: true } } } } },
      },
      media: { select: { id: true } },
    },
  });
  if (!person) return null;

  const lifeEvent = (type: string) => {
    const event = person.eventParticipations.find((p) => p.event.type === type)?.event;
    if (!event) return undefined;
    return {
      ...(isDateRange(event.date) ? { date: event.date } : {}),
      ...(event.place ? { place: event.place.name } : {}),
    };
  };

  const parents = new Set<string>();
  const spouses = new Set<string>();
  const children = new Set<string>();
  for (const own of person.participations) {
    for (const other of own.relation.participations) {
      if (other.personId === person.id || other.person.status !== "ACTIVE") continue;
      const label = parseName(other.person.name).displayForm;
      if (own.relation.type === RELATION_TYPES.UNION) spouses.add(label);
      else if (own.role === RELATION_ROLES.CHILD && other.role === RELATION_ROLES.PARENT) parents.add(label);
      else if (own.role === RELATION_ROLES.PARENT && other.role === RELATION_ROLES.CHILD) children.add(label);
    }
  }

  return {
    id: person.id,
    slug: person.slug,
    displayForm: parseName(person.name).displayForm,
    gender: person.gender,
    birth: lifeEvent(EVENT_TYPES.BIRTH),
    death: lifeEvent(EVENT_TYPES.DEATH),
    hasPortrait: !!person.portraitMediaId,
    relatives: { parents: [...parents], spouses: [...spouses], children: [...children] },
    eventCount: person.eventParticipations.length,
    mediaCount: person.media.length,
  };
}

export async function loadMergePreview(keepId: string, otherId: string): Promise<MergePreview | null> {
  const [keep, other] = await Promise.all([summarize(keepId), summarize(otherId)]);
  return keep && other ? { keep, other } : null;
}

const CERTAINTY_ORDER = ["UNKNOWN", "LOW", "MEDIUM", "HIGH"];

/** Valeur du côté choisi, ou à défaut celle de l'autre côté (rien n'est perdu). */
function pick<T>(side: MergeSide, keepValue: T | null | undefined, otherValue: T | null | undefined) {
  const preferred = side === "other" ? otherValue : keepValue;
  const fallback = side === "other" ? keepValue : otherValue;
  return preferred ?? fallback ?? null;
}

type Tx = Prisma.TransactionClient;

/** Rattache à l'événement conservé les médias, récits, assertions et
 * participants absents de l'événement qui disparaît, puis supprime ce dernier. */
async function foldEventInto(tx: Tx, loserId: string, winnerId: string) {
  await tx.media.updateMany({ where: { eventId: loserId }, data: { eventId: winnerId } });
  await tx.story.updateMany({ where: { eventId: loserId }, data: { eventId: winnerId } });
  await tx.assertion.updateMany({ where: { eventId: loserId }, data: { eventId: winnerId } });
  const present = new Set(
    (await tx.eventParticipation.findMany({ where: { eventId: winnerId } })).map((p) => p.personId),
  );
  for (const participation of await tx.eventParticipation.findMany({ where: { eventId: loserId } })) {
    if (!present.has(participation.personId)) {
      await tx.eventParticipation.update({ where: { id: participation.id }, data: { eventId: winnerId } });
    }
  }
  await tx.event.delete({ where: { id: loserId } });
}

/** Naissance / décès : un seul fait de chaque type subsiste, celui choisi
 * (si un seul côté en a un, il est simplement conservé). */
async function resolveLifeEvent(tx: Tx, keepId: string, otherId: string, type: string, side: MergeSide) {
  const find = (personId: string) =>
    tx.event.findMany({
      where: { type, participations: { some: { personId } } },
      orderBy: { createdAt: "asc" },
    });
  const keepEvents = await find(keepId);
  const otherEvents = await find(otherId);
  if (keepEvents.length === 0 || otherEvents.length === 0) return;
  const winners = side === "other" ? otherEvents : keepEvents;
  const losers = side === "other" ? keepEvents : otherEvents;
  for (const loser of losers) {
    if (!winners.some((w) => w.id === loser.id)) await foldEventInto(tx, loser.id, winners[0].id);
  }
}

async function mergeEvents(tx: Tx, keepId: string, otherId: string) {
  const keepEventIds = new Set(
    (await tx.eventParticipation.findMany({ where: { personId: keepId } })).map((p) => p.eventId),
  );
  const moved: string[] = [];
  for (const participation of await tx.eventParticipation.findMany({ where: { personId: otherId } })) {
    if (keepEventIds.has(participation.eventId)) {
      await tx.eventParticipation.delete({ where: { id: participation.id } });
    } else {
      await tx.eventParticipation.update({ where: { id: participation.id }, data: { personId: keepId } });
      moved.push(participation.eventId);
    }
  }

  // Un même fait saisi des deux côtés (même type, date, lieu…) n'est gardé
  // qu'une fois.
  const key = (e: {
    type: string;
    title: string | null;
    date: unknown;
    placeId: string | null;
    description: string | null;
  }) => JSON.stringify([e.type, e.title, e.date, e.placeId, e.description]);
  const originals = await tx.event.findMany({ where: { id: { in: [...keepEventIds] } } });
  const byKey = new Map(originals.map((e) => [key(e), e.id]));
  for (const event of await tx.event.findMany({ where: { id: { in: moved } } })) {
    const twin = byKey.get(key(event));
    if (twin && twin !== event.id) await foldEventInto(tx, event.id, twin);
  }
}

async function mergeRelations(tx: Tx, keepId: string, otherId: string) {
  const affected = new Set<string>();
  for (const participation of await tx.relationParticipation.findMany({ where: { personId: otherId } })) {
    affected.add(participation.relationId);
    const already = await tx.relationParticipation.findUnique({
      where: { relationId_personId: { relationId: participation.relationId, personId: keepId } },
    });
    if (already) await tx.relationParticipation.delete({ where: { id: participation.id } });
    else await tx.relationParticipation.update({ where: { id: participation.id }, data: { personId: keepId } });
  }

  // Relations devenues invalides (ex. union entre les deux doublons).
  const touched = await tx.relation.findMany({
    where: { id: { in: [...affected] } },
    include: { participations: true },
  });
  for (const relation of touched) {
    const roles = relation.participations.map((p) => p.role);
    const invalid =
      relation.type === RELATION_TYPES.UNION
        ? relation.participations.length < 2
        : !roles.includes(RELATION_ROLES.PARENT) || !roles.includes(RELATION_ROLES.CHILD);
    if (invalid) {
      await tx.relation.delete({ where: { id: relation.id } });
      affected.delete(relation.id);
    }
  }

  // Fusion des relations devenues identiques : mêmes conjoints (union) ou
  // mêmes parents (famille parent-enfant, dont les enfants sont réunis).
  const mine = await tx.relation.findMany({
    where: { participations: { some: { personId: keepId } } },
    include: { participations: true },
    orderBy: { createdAt: "asc" },
  });
  const groups = new Map<string, typeof mine>();
  for (const relation of mine) {
    const anchor =
      relation.type === RELATION_TYPES.UNION
        ? relation.participations
        : relation.participations.filter((p) => p.role === RELATION_ROLES.PARENT);
    const key = `${relation.type}|${anchor.map((p) => p.personId).sort().join(",")}`;
    groups.set(key, [...(groups.get(key) ?? []), relation]);
  }
  for (const group of groups.values()) {
    if (group.length < 2 || !group.some((r) => affected.has(r.id))) continue;
    const [target, ...duplicates] = group;
    const present = new Set(target.participations.map((p) => p.personId));
    let certainty = target.certainty;
    for (const duplicate of duplicates) {
      for (const participation of duplicate.participations) {
        if (present.has(participation.personId)) continue;
        await tx.relationParticipation.update({
          where: { id: participation.id },
          data: { relationId: target.id },
        });
        present.add(participation.personId);
      }
      if (CERTAINTY_ORDER.indexOf(duplicate.certainty) > CERTAINTY_ORDER.indexOf(certainty)) {
        certainty = duplicate.certainty;
      }
      await tx.relation.delete({ where: { id: duplicate.id } });
    }
    if (certainty !== target.certainty) {
      await tx.relation.update({ where: { id: target.id }, data: { certainty } });
    }
  }
}

export async function mergePersons(input: {
  treeId: string;
  keepId: string;
  otherId: string;
  choices: MergeChoices;
  actor: string;
}): Promise<MergeResult> {
  const { treeId, keepId, otherId, choices, actor } = input;

  return prisma.$transaction(
    async (tx): Promise<MergeResult> => {
      const keep = await tx.person.findUnique({ where: { id: keepId }, include: { memberships: true } });
      const other = await tx.person.findUnique({ where: { id: otherId }, include: { memberships: true } });
      if (!keep || !other || keep.status !== "ACTIVE" || other.status !== "ACTIVE") {
        return { ok: false, status: 404, error: "Personne introuvable." };
      }

      await resolveLifeEvent(tx, keepId, otherId, EVENT_TYPES.BIRTH, choices.birth);
      await resolveLifeEvent(tx, keepId, otherId, EVENT_TYPES.DEATH, choices.death);
      await mergeEvents(tx, keepId, otherId);
      await mergeRelations(tx, keepId, otherId);

      await tx.assertion.updateMany({ where: { subjectId: otherId }, data: { subjectId: keepId } });
      await tx.media.updateMany({ where: { personId: otherId }, data: { personId: keepId } });
      await tx.comment.updateMany({
        where: { objectType: OBJECT_TYPES.PERSON, objectId: otherId },
        data: { objectId: keepId },
      });
      await tx.tree.updateMany({ where: { rootPersonId: otherId }, data: { rootPersonId: keepId } });

      const keepTrees = new Set(keep.memberships.map((m) => m.treeId));
      for (const membership of other.memberships) {
        if (!keepTrees.has(membership.treeId)) {
          await tx.membership.create({ data: { treeId: membership.treeId, personId: keepId } });
        }
      }

      const gender = pick(
        choices.gender,
        keep.gender === "UNKNOWN" ? null : keep.gender,
        other.gender === "UNKNOWN" ? null : other.gender,
      );
      const portraitMediaId = pick(choices.portrait, keep.portraitMediaId, other.portraitMediaId);
      // Libère la photo de la fiche fusionnée avant de l'attribuer à l'autre.
      await tx.person.update({
        where: { id: otherId },
        data: { status: "DELETED", deletedAt: new Date(), portraitMediaId: null },
      });
      const updated = await tx.person.update({
        where: { id: keepId },
        data: {
          name: (choices.name === "other" ? other.name : keep.name) as Prisma.InputJsonValue,
          gender: gender ?? "UNKNOWN",
          portraitMediaId,
        },
      });

      await recordChange(
        {
          treeId,
          objectType: OBJECT_TYPES.PERSON,
          objectId: keepId,
          action: CHANGE_ACTIONS.UPDATE,
          actor,
          previousValue: { name: keep.name, gender: keep.gender },
          newValue: { name: updated.name, gender: updated.gender },
          reason: `Fusion avec ${parseName(other.name).displayForm}`,
        },
        tx,
      );
      await recordChange(
        {
          treeId,
          objectType: OBJECT_TYPES.PERSON,
          objectId: otherId,
          action: CHANGE_ACTIONS.DELETE,
          actor,
          previousValue: { status: "ACTIVE" },
          newValue: { status: "DELETED" },
          reason: `Fusionnée dans ${parseName(keep.name).displayForm}`,
        },
        tx,
      );

      return { ok: true, keepId };
    },
    { timeout: 30000 },
  );
}
