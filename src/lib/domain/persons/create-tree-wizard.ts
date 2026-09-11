// Création en une transaction d'un arbre avec sa personne souche et,
// optionnellement, ses parents (père/mère). Les relations PARENT_CHILD
// (parent → enfant) sont créées pour chaque parent fourni. Utilisé par
// `POST /api/v1/trees` (assistant « Nouvel arbre »).

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { slugify, uniqueSlug } from "@/lib/domain/slugs/slug";
import { recordChange, CHANGE_ACTIONS } from "@/lib/audit/versioning";
import { OBJECT_TYPES } from "@/lib/domain/changes/change";
import { validateRelation, type RelationInput, type ParticipationInput } from "@/lib/domain/relations/relation";
import { draftTreeName } from "./person-draft";
import { createPersonFromDraft, type CreatedPerson } from "./create-person";
import type { PersonDraft } from "./person-draft";

export type WizardParents = {
  father?: PersonDraft;
  mother?: PersonDraft;
};

export type CreatedTreeWithRoot = {
  tree: { id: string; name: string; slug: string };
  person: CreatedPerson;
  parents: { father?: CreatedPerson; mother?: CreatedPerson };
  /** Présente quand les deux parents sont créés avec l'arbre. */
  unionId: string | null;
};

/**
 * Crée un arbre, sa personne souche et (si fournis) ses parents en une
 * seule transaction : l'arbre + le membre OWNER, la souche, chaque parent,
 * et la relation PARENT_CHILD parent → enfant. Toute erreur annule tout.
 */
export async function createTreeFromWizard(params: {
  name?: string;
  rootPerson: PersonDraft;
  parents?: WizardParents;
  ownerUserId: string;
}): Promise<CreatedTreeWithRoot> {
  const { name, rootPerson, parents, ownerUserId } = params;

  return prisma.$transaction(async (tx) => {
    const finalName = (name && name.trim()) || draftTreeName(rootPerson);
    const slug = await uniqueSlug(slugify(finalName), async (candidate) => {
      const existing = await tx.tree.findUnique({
        where: { slug: candidate },
        select: { id: true },
      });
      return existing !== null;
    });

    const tree = await tx.tree.create({
      data: {
        name: finalName,
        slug,
        treeMembers: { create: [{ userId: ownerUserId, role: "OWNER" }] },
      },
    });

    await recordChange(
      {
        treeId: tree.id,
        objectType: OBJECT_TYPES.TREE,
        objectId: tree.id,
        action: CHANGE_ACTIONS.CREATE,
        actor: ownerUserId,
        newValue: { name: finalName, slug },
      },
      tx,
    );

    const person = await createPersonFromDraft(
      tree.id,
      rootPerson,
      ownerUserId,
      tx,
    );

    // La personne souche devient le centre par défaut de l'arbre
    // généalogique (fenêtre chargée n-2/n+2, itération 15).
    await tx.tree.update({
      where: { id: tree.id },
      data: { rootPersonId: person.id },
    });

    const createdParents: { father?: CreatedPerson; mother?: CreatedPerson } =
      {};
    for (const slot of ["father", "mother"] as const) {
      const draft = parents?.[slot];
      if (!draft) continue;

      const parentPerson = await createPersonFromDraft(
        tree.id,
        draft,
        ownerUserId,
        tx,
      );

      const participations = [
        { personId: parentPerson.id, role: "PARENT" as const },
        { personId: person.id, role: "CHILD" as const },
      ];
      const relationInput: RelationInput = {
        type: "PARENT_CHILD",
        certainty: "UNKNOWN",
        treeId: tree.id,
        participations,
      };
      const validation = validateRelation(relationInput);
      if (!validation.ok) {
        throw new Error(validation.errors.join(" "));
      }

      const relation = await tx.relation.create({
        data: {
          treeId: tree.id,
          type: relationInput.type,
          certainty: relationInput.certainty,
          participations: {
            create: participations.map((p) => ({
              personId: p.personId,
              role: p.role,
              sequence: null,
            })),
          },
        },
      });

      await recordChange(
        {
          treeId: tree.id,
          objectType: OBJECT_TYPES.RELATION,
          objectId: relation.id,
          action: CHANGE_ACTIONS.CREATE,
          actor: ownerUserId,
          newValue: { type: relationInput.type, participations },
        },
        tx,
      );

      createdParents[slot] = parentPerson;
    }

    const unionId = await createParentsUnion(
      tx,
      tree.id,
      ownerUserId,
      createdParents,
    );

    return {
      tree: { id: tree.id, name: tree.name, slug: tree.slug },
      person,
      parents: createdParents,
      unionId,
    };
  });
}

/**
 * Quand les deux parents sont créés avec l'arbre, les unit en couple :
 * l'union (SPOUSE/SPOUSE) fait apparaître la famille (parents + enfant)
 * dans la vue familiale de la page arbre.
 */
async function createParentsUnion(
  tx: Prisma.TransactionClient,
  treeId: string,
  actorUserId: string,
  parents: { father?: CreatedPerson; mother?: CreatedPerson },
): Promise<string | null> {
  if (!parents.father || !parents.mother) return null;

  const participations: ParticipationInput[] = [
    { personId: parents.father.id, role: "SPOUSE" },
    { personId: parents.mother.id, role: "SPOUSE" },
  ];
  const unionInput: RelationInput = {
    type: "UNION",
    certainty: "UNKNOWN",
    treeId,
    participations,
  };
  const validation = validateRelation(unionInput);
  if (!validation.ok) {
    throw new Error(validation.errors.join(" "));
  }

  const union = await tx.relation.create({
    data: {
      treeId,
      type: unionInput.type,
      certainty: unionInput.certainty,
      participations: {
        create: participations.map((p) => ({
          personId: p.personId,
          role: p.role,
          sequence: null,
        })),
      },
    },
  });

  await recordChange(
    {
      treeId,
      objectType: OBJECT_TYPES.RELATION,
      objectId: union.id,
      action: CHANGE_ACTIONS.CREATE,
      actor: actorUserId,
      newValue: { type: unionInput.type, participations },
    },
    tx,
  );

  return union.id;
}