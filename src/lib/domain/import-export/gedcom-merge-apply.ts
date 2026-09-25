// Application d'une session de fusion GEDCOM validée à l'écran de
// comparaison : met à jour les fiches existantes champ par champ selon la
// source choisie, crée les nouvelles personnes encore cochées avec leurs
// relations de parenté (déduites des familles du fichier GEDCOM), et ignore
// le reste (personnes identiques, candidats décochés).
//
// Portée volontairement restreinte par rapport à l'import direct complet
// (`/api/v1/import`) : seuls les champs exposés à l'écran de comparaison
// (nom, sexe, naissance, décès) sont écrits ; sources, citations et faits
// secondaires (profession, résidence…) d'un candidat ajouté ne sont pas
// repris ici — l'écran de comparaison ne les présente pas non plus pour
// l'instant.

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { createName } from "@/lib/domain/names/name";
import { parseName, serializeName } from "@/lib/domain/names/persist";
import { slugify, uniqueSlug } from "@/lib/domain/slugs/slug";
import { EVENT_TYPES, EVENT_ROLES } from "@/lib/domain/events/event";
import { PLACE_TYPES } from "@/lib/domain/places/place";
import { recordChange, CHANGE_ACTIONS } from "@/lib/audit/versioning";
import { OBJECT_TYPES } from "@/lib/domain/changes/change";
import type { GedcomParsed, GedcomPerson } from "@/lib/domain/import-export/gedcom";
import {
  groupByNormalizedName,
  matchExistingPerson,
  type ExistingPersonRecord,
  type FieldKey,
  type GedcomMergeDiff,
} from "@/lib/domain/import-export/gedcom-merge";

export type GedcomMergeApplyChoices = {
  /** Source choisie par personne/champ, pour les seuls champs qui
   * différaient (voir `PersonDiff.fields`) — clé `${personId}:${key}`. Les
   * champs absents retombent sur le choix par défaut du diff. */
  fieldChoices: Record<string, "existing" | "import">;
  /** Xref (`NewPersonCandidate.tempId`) des candidats à créer — remplace
   * entièrement `included` du diff stocké (l'utilisateur a pu décocher). */
  includedTempIds: string[];
  /** Candidats à fusionner dans une fiche existante (proposée par
   * `NewPersonCandidate.possibleDuplicate`) plutôt qu'à créer : tempId →
   * id de la fiche. Doivent aussi figurer dans `includedTempIds`. */
  mergeIntoExisting: Record<string, string>;
  /** Choix de source par champ pour les candidats rattachés à une fiche
   * existante : clé `${tempId}:${champ}`. Absent : choix par défaut. */
  attachFieldChoices: Record<string, "existing" | "import">;
  /** Conflits de troisième parent à résoudre par remplacement : clé
   * `${xrefEnfant}:${xrefParent}` → id du parent existant à remplacer. Sans
   * entrée, le lien entrant est ignoré. */
  parentConflictChoices: Record<string, string>;
};

export type GedcomMergeApplyResult = {
  updatedCount: number;
  addedCount: number;
};

export async function applyGedcomMerge(
  session: { id: string; treeId: string; createdBy: string; parsed: GedcomParsed; diff: GedcomMergeDiff },
  choices: GedcomMergeApplyChoices,
): Promise<GedcomMergeApplyResult> {
  const { treeId, createdBy } = session;
  const parsedByXref = new Map(session.parsed.persons.map((p) => [p.xref, p]));

  return prisma.$transaction(
    async (tx) => {
      let updatedCount = 0;

      // --- Fiches à vérifier : mise à jour champ par champ -----------------
      for (const personDiff of session.diff.personDiffs) {
        const imported = parsedByXref.get(personDiff.importedXref);
        if (!imported) continue;

        const resolved = new Map<FieldKey, "existing" | "import">();
        for (const field of personDiff.fields) {
          resolved.set(field.key, choices.fieldChoices[`${personDiff.personId}:${field.key}`] ?? field.chosenSource);
        }
        if (![...resolved.values()].some((source) => source === "import")) continue; // rien à changer

        const changed = await applyPersonFieldUpdates(tx, treeId, personDiff.personId, imported, resolved);
        if (changed) {
          updatedCount += 1;
          await recordChange(
            { treeId, objectType: OBJECT_TYPES.PERSON, objectId: personDiff.personId, action: CHANGE_ACTIONS.UPDATE, actor: createdBy, reason: "Fusion GEDCOM" },
            tx,
          );
        }
      }

      // --- Nouvelles personnes : création + relations -----------------------
      const includedXrefs = new Set(choices.includedTempIds);
      const includedAll = session.diff.newPersonCandidates.filter((c) => includedXrefs.has(c.tempId));
      const mergedCandidates = includedAll.filter(
        (c) => choices.mergeIntoExisting[c.tempId] && c.existingOptions?.some((o) => o.personId === choices.mergeIntoExisting[c.tempId]),
      );
      const mergedXrefs = new Set(mergedCandidates.map((c) => c.tempId));
      const includedCandidates = includedAll.filter((c) => !mergedXrefs.has(c.tempId));

      const personIdByXref = new Map<string, string>(session.diff.personDiffs.map((d) => [d.importedXref, d.personId]));
      // Les personnes rapprochées mais sans champ différent (identiques) ne
      // sont pas dans `personDiffs` : il faut aussi les retrouver pour que
      // les relations des nouveaux candidats puissent s'y rattacher.
      for (const person of session.parsed.persons) {
        if (personIdByXref.has(person.xref)) continue;
        if (includedXrefs.has(person.xref)) continue; // sera créée ci-dessous
        const isNewCandidate = session.diff.newPersonCandidates.some((c) => c.tempId === person.xref);
        if (isNewCandidate) continue;
        const matched = await findMatchedPersonId(tx, treeId, person);
        if (matched) personIdByXref.set(person.xref, matched);
      }

      // Fusion dans une fiche existante : ses relations s'y rattachent, et ses
      // champs vides sont complétés (jamais écrasés).
      for (const candidate of mergedCandidates) {
        const imported = parsedByXref.get(candidate.tempId);
        const existingId = choices.mergeIntoExisting[candidate.tempId];
        personIdByXref.set(candidate.tempId, existingId);
        if (!imported) continue;
        const option = candidate.existingOptions!.find((o) => o.personId === existingId)!;
        const resolved = new Map<FieldKey, "existing" | "import">();
        for (const field of option.fields) {
          resolved.set(field.key, choices.attachFieldChoices[`${candidate.tempId}:${field.key}`] ?? field.chosenSource);
        }
        if ([...resolved.values()].some((v) => v === "import") && (await applyPersonFieldUpdates(tx, treeId, existingId, imported, resolved))) {
          updatedCount += 1;
          await recordChange(
            { treeId, objectType: OBJECT_TYPES.PERSON, objectId: existingId, action: CHANGE_ACTIONS.UPDATE, actor: createdBy, reason: "Fusion GEDCOM (rattachement à une fiche existante)" },
            tx,
          );
        }
      }

      const allSlugs = new Set((await tx.person.findMany({ select: { slug: true } })).map((p) => p.slug));
      const placeIdByName = new Map<string, string>();
      async function resolvePlaceId(name: string | undefined): Promise<string | undefined> {
        if (!name) return undefined;
        const cached = placeIdByName.get(name);
        if (cached) return cached;
        const created = await tx.place.create({ data: { treeId, name, type: PLACE_TYPES.OTHER } });
        placeIdByName.set(name, created.id);
        return created.id;
      }

      for (const candidate of includedCandidates) {
        const imported = parsedByXref.get(candidate.tempId);
        if (!imported) continue;

        const name = createName({ givenNames: imported.givenNames, surnameParts: imported.surnameParts });
        const slug = await uniqueSlug(slugify(name.displayForm) || "personne", async (c) => allSlugs.has(c));
        allSlugs.add(slug);

        const created = await tx.person.create({
          data: { name: serializeName(name), slug, gender: imported.gender, memberships: { create: [{ treeId }] } },
        });
        personIdByXref.set(imported.xref, created.id);

        if (imported.birthDate || imported.birthPlace) {
          const placeId = await resolvePlaceId(imported.birthPlace);
          await tx.event.create({
            data: {
              treeId,
              type: EVENT_TYPES.BIRTH,
              ...(imported.birthDate ? { date: { start: imported.birthDate } } : {}),
              ...(placeId ? { placeId } : {}),
              participations: { create: [{ personId: created.id, role: EVENT_ROLES.PRIMARY }] },
            },
          });
        }
        if (imported.deathDate || imported.deathPlace) {
          const placeId = await resolvePlaceId(imported.deathPlace);
          await tx.event.create({
            data: {
              treeId,
              type: EVENT_TYPES.DEATH,
              ...(imported.deathDate ? { date: { start: imported.deathDate } } : {}),
              ...(placeId ? { placeId } : {}),
              participations: { create: [{ personId: created.id, role: EVENT_ROLES.PRIMARY }] },
            },
          });
        }

        await recordChange(
          { treeId, objectType: OBJECT_TYPES.PERSON, objectId: created.id, action: CHANGE_ACTIONS.CREATE, actor: createdBy, reason: "Fusion GEDCOM" },
          tx,
        );
      }

      // Relations (unions + parent-enfant) des familles touchant au moins
      // une personne désormais connue (rapprochée ou nouvellement créée) —
      // les deux bouts doivent être connus, sinon la famille est ignorée
      // pour cette relation précise (l'autre bout n'a pas été retenu).
      for (const family of session.parsed.families) {
        const husbandId = family.husband ? personIdByXref.get(family.husband) : undefined;
        const wifeId = family.wife ? personIdByXref.get(family.wife) : undefined;

        if (husbandId && wifeId && husbandId !== wifeId) {
          const exists = await tx.relationParticipation.findFirst({
            where: {
              personId: husbandId,
              relation: { treeId, type: "UNION", participations: { some: { personId: wifeId } } },
            },
          });
          if (!exists) {
            await tx.relation.create({
              data: {
                treeId,
                type: "UNION",
                certainty: "HIGH",
                participations: { create: [{ personId: husbandId, role: "SPOUSE", sequence: 1 }, { personId: wifeId, role: "SPOUSE", sequence: 2 }] },
              },
            });
          }
        }

        const parentEntries = [
          { xref: family.husband, id: husbandId },
          { xref: family.wife, id: wifeId },
        ].filter((e): e is { xref: string; id: string } => Boolean(e.xref && e.id));
        for (const childXref of family.children) {
          const childId = personIdByXref.get(childXref);
          if (!childId) continue;
          for (const parent of parentEntries) {
            const parentId = parent.id;
            if (parentId === childId) continue;
            // Un enfant n'a que deux parents : si la fiche existante en a déjà
            // deux (dont aucun n'est celui-ci), ajouter un troisième casserait
            // l'affichage de l'arbre (couple parental supposé unique). Ignoré
            // par défaut ; l'utilisateur peut choisir de remplacer un des deux
            // parents (voir `GedcomMergeDiff.parentConflicts`).
            const knownParents = await tx.relationParticipation.findMany({
              where: { personId: childId, role: "CHILD", relation: { treeId, type: "PARENT_CHILD" } },
              select: { relationId: true, relation: { select: { participations: { where: { role: "PARENT" }, select: { personId: true } } } } },
            });
            const parentRelations = new Map<string, string>();
            for (const k of knownParents) for (const p of k.relation.participations) parentRelations.set(p.personId, k.relationId);
            if (parentRelations.size >= 2 && !parentRelations.has(parentId)) {
              const replaceId = choices.parentConflictChoices[`${childXref}:${parent.xref}`];
              const conflict = session.diff.parentConflicts?.find((c) => c.childXref === childXref && c.parentXref === parent.xref);
              const replaceRelation = replaceId ? parentRelations.get(replaceId) : undefined;
              if (!replaceId || !replaceRelation || !conflict?.existingParents.some((p) => p.personId === replaceId)) continue;
              await tx.relation.delete({ where: { id: replaceRelation } });
            }
            const exists = await tx.relationParticipation.findFirst({
              where: {
                personId: parentId,
                role: "PARENT",
                relation: { treeId, type: "PARENT_CHILD", participations: { some: { personId: childId, role: "CHILD" } } },
              },
            });
            if (exists) continue;
            await tx.relation.create({
              data: {
                treeId,
                type: "PARENT_CHILD",
                certainty: "HIGH",
                participations: { create: [{ personId: parentId, role: "PARENT" }, { personId: childId, role: "CHILD" }] },
              },
            });
          }
        }
      }

      await tx.gedcomImportSession.update({
        where: { id: session.id },
        data: { status: "APPLIED", appliedAt: new Date() },
      });

      return { updatedCount, addedCount: includedCandidates.length };
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
}

async function findMatchedPersonId(
  tx: Prisma.TransactionClient,
  treeId: string,
  person: GedcomPerson,
): Promise<string | undefined> {
  const name = createName({ givenNames: person.givenNames, surnameParts: person.surnameParts });
  const existing = (await tx.person.findMany({
    where: { memberships: { some: { treeId } } },
    select: {
      id: true,
      slug: true,
      name: true,
      gender: true,
      eventParticipations: {
        select: {
          role: true,
          event: { select: { type: true, date: true, place: { select: { name: true } } } },
        },
      },
    },
  })) as ExistingPersonRecord[];
  const byNormalizedName = groupByNormalizedName(existing);
  return matchExistingPerson(existing, byNormalizedName, person, name.normalized)?.id;
}

async function applyPersonFieldUpdates(
  tx: Prisma.TransactionClient,
  treeId: string,
  personId: string,
  imported: GedcomPerson,
  resolved: Map<FieldKey, "existing" | "import">,
): Promise<boolean> {
  let changed = false;

  if (resolved.get("givenNames") === "import" || resolved.get("surnameParts") === "import") {
    const current = await tx.person.findUniqueOrThrow({ where: { id: personId }, select: { name: true } });
    const currentName = parseName(current.name);
    const nextName = createName({
      givenNames: resolved.get("givenNames") === "import" ? imported.givenNames : currentName.givenNames,
      surnameParts: resolved.get("surnameParts") === "import" ? imported.surnameParts : currentName.surnameParts,
      prefix: currentName.prefix,
      suffix: currentName.suffix,
    });
    await tx.person.update({ where: { id: personId }, data: { name: serializeName(nextName) } });
    changed = true;
  }

  if (resolved.get("gender") === "import") {
    await tx.person.update({ where: { id: personId }, data: { gender: imported.gender } });
    changed = true;
  }

  const placeIdByName = new Map<string, string>();
  async function resolvePlaceId(name: string | undefined): Promise<string | undefined> {
    if (!name) return undefined;
    const cached = placeIdByName.get(name);
    if (cached) return cached;
    const created = await tx.place.create({ data: { treeId, name, type: PLACE_TYPES.OTHER } });
    placeIdByName.set(name, created.id);
    return created.id;
  }

  for (const [type, dateKey, placeKey] of [
    [EVENT_TYPES.BIRTH, "birthDate", "birthPlace"],
    [EVENT_TYPES.DEATH, "deathDate", "deathPlace"],
  ] as const) {
    const wantsDate = resolved.get(dateKey) === "import";
    const wantsPlace = resolved.get(placeKey) === "import";
    if (!wantsDate && !wantsPlace) continue;

    const existingEvent = await tx.event.findFirst({
      where: { treeId, type, participations: { some: { personId, role: EVENT_ROLES.PRIMARY } } },
    });
    const date = imported[dateKey];
    const placeId = wantsPlace ? await resolvePlaceId(imported[placeKey]) : (existingEvent?.placeId ?? undefined);

    if (existingEvent) {
      await tx.event.update({
        where: { id: existingEvent.id },
        data: {
          ...(wantsDate && date ? { date: { start: date } } : {}),
          ...(wantsPlace ? { placeId: placeId ?? null } : {}),
        },
      });
    } else {
      await tx.event.create({
        data: {
          treeId,
          type,
          ...(wantsDate && date ? { date: { start: date } } : {}),
          ...(placeId ? { placeId } : {}),
          participations: { create: [{ personId, role: EVENT_ROLES.PRIMARY }] },
        },
      });
    }
    changed = true;
  }

  return changed;
}
