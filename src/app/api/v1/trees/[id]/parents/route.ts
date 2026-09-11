import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import { recordChange, CHANGE_ACTIONS } from "@/lib/audit/versioning";
import { OBJECT_TYPES } from "@/lib/domain/changes/change";
import { validateRelation, type RelationInput } from "@/lib/domain/relations/relation";
import { parsePersonDraft } from "@/lib/domain/persons/person-draft";
import { createPersonFromDraft } from "@/lib/domain/persons/create-person";
import { draftTreeName } from "@/lib/domain/persons/person-draft";

// Ajout d'un parent (père/mère) à une personne existante dans l'arbre. Crée
// la personne du parent puis la relie, via **une relation PARENT_CHILD par
// enfant**, à `childId` **et à tous ses frères/sœurs déjà connus** (les
// autres enfants partageant au moins un parent déjà enregistré avec
// `childId`) — sans quoi le nouveau parent ne co-parenterait qu'un seul
// enfant de la fratrie existante, fragmentant à tort la famille en deux
// groupes distincts dans la forêt généalogique (voir `tree.ts`, qui groupe
// les enfants par ensemble de parents). Sans parent déjà connu pour
// `childId` (premier parent ajouté), la fratrie est juste `childId` seul.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: treeId } = await params;
  const auth = await requirePermission(request, treeId, PERMISSIONS.CREATE);
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => null);
  const childId = typeof body?.childId === "string" ? body.childId : null;
  const draft = parsePersonDraft(body?.person ?? null);

  if (!childId || !draft) {
    return NextResponse.json(
      { error: "Parent invalide (enfant et informations du parent requis)." },
      { status: 400 },
    );
  }

  const child = await prisma.membership.findUnique({
    where: { treeId_personId: { treeId, personId: childId } },
  });
  if (!child) {
    return NextResponse.json(
      { error: "L'enfant n'appartient pas à cet arbre." },
      { status: 404 },
    );
  }

  // Nom de l'arbre enrichi si le parent porte un nom de famille distinct.
  const tree = await prisma.tree.findUnique({ where: { id: treeId } });
  if (!tree) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }
  const parentName = draftTreeName(draft);
  const derivedName = tree.name.startsWith("Famille ") ? tree.name : parentName;
  if (derivedName !== tree.name) {
    await prisma.tree.update({ where: { id: treeId }, data: { name: derivedName } });
    await recordChange({
      treeId,
      objectType: OBJECT_TYPES.TREE,
      objectId: treeId,
      action: CHANGE_ACTIONS.UPDATE,
      actor: auth.userId,
      previousValue: { name: tree.name },
      newValue: { name: derivedName },
    });
  }

  // Fratrie existante de `childId` : tous les enfants partageant au moins un
  // parent déjà connu avec lui (childId inclus), pour que le nouveau parent
  // co-parente tout le monde, pas seulement `childId`.
  const ownRelations = await prisma.relation.findMany({
    where: {
      treeId,
      type: "PARENT_CHILD",
      participations: { some: { personId: childId, role: "CHILD" } },
    },
    include: { participations: true },
  });
  const existingParentIds = new Set<string>();
  for (const relation of ownRelations) {
    for (const participation of relation.participations) {
      if (participation.role === "PARENT") existingParentIds.add(participation.personId);
    }
  }
  const siblingIds = new Set<string>([childId]);
  if (existingParentIds.size > 0) {
    const siblingRelations = await prisma.relation.findMany({
      where: {
        treeId,
        type: "PARENT_CHILD",
        participations: { some: { personId: { in: [...existingParentIds] }, role: "PARENT" } },
      },
      include: { participations: true },
    });
    for (const relation of siblingRelations) {
      for (const participation of relation.participations) {
        if (participation.role === "CHILD") siblingIds.add(participation.personId);
      }
    }
  }

  const parent = await createPersonFromDraft(treeId, draft, auth.userId);

  const relations = [];
  for (const siblingId of siblingIds) {
    const relationInput: RelationInput = {
      type: "PARENT_CHILD",
      certainty: "UNKNOWN",
      treeId,
      participations: [
        { personId: parent.id, role: "PARENT" },
        { personId: siblingId, role: "CHILD" },
      ],
    };
    const validation = validateRelation(relationInput);
    if (!validation.ok) {
      return NextResponse.json(
        { error: validation.errors.join(" ") },
        { status: 400 },
      );
    }
    const relation = await prisma.relation.create({
      data: {
        treeId,
        type: relationInput.type,
        certainty: relationInput.certainty,
        participations: {
          create: relationInput.participations.map((p) => ({
            personId: p.personId,
            role: p.role,
            sequence: null,
          })),
        },
      },
      include: { participations: true },
    });
    await recordChange({
      treeId,
      objectType: OBJECT_TYPES.RELATION,
      objectId: relation.id,
      action: CHANGE_ACTIONS.CREATE,
      actor: auth.userId,
      newValue: { type: relationInput.type, participations: relationInput.participations },
    });
    relations.push(relation);
  }

  return NextResponse.json({ parent, relations }, { status: 201 });
}