import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import { recordChange, CHANGE_ACTIONS } from "@/lib/audit/versioning";
import { OBJECT_TYPES } from "@/lib/domain/changes/change";
import { validateRelation, type RelationInput } from "@/lib/domain/relations/relation";
import { parsePersonDraft } from "@/lib/domain/persons/person-draft";
import { createPersonFromDraft } from "@/lib/domain/persons/create-person";

// Ajout d'un frère/une sœur à une personne existante dans l'arbre : crée la
// personne puis la rattache, via une relation PARENT_CHILD **par parent déjà
// connu** de `personId` (jamais de création de nouveaux parents — l'action
// n'est proposée côté UI que si au moins un parent de `personId` est déjà
// connu). `buildGenealogyForest` unit les parents d'un enfant à travers
// toutes ses relations PARENT_CHILD (voir `tree.ts`, `parentsByChild`) :
// une relation par parent reconstruit exactement le même groupement de
// famille qu'une seule relation à deux parents.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: treeId } = await params;
  const auth = await requirePermission(request, treeId, PERMISSIONS.CREATE);
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => null);
  const personId = typeof body?.personId === "string" ? body.personId : null;
  const draft = parsePersonDraft(body?.person ?? null);

  if (!personId || !draft) {
    return NextResponse.json(
      { error: "Frère/sœur invalide (personne et informations requises)." },
      { status: 400 },
    );
  }

  const membership = await prisma.membership.findUnique({
    where: { treeId_personId: { treeId, personId } },
  });
  if (!membership) {
    return NextResponse.json(
      { error: "Cette personne n'appartient pas à cet arbre." },
      { status: 404 },
    );
  }

  const ownRelations = await prisma.relation.findMany({
    where: {
      treeId,
      type: "PARENT_CHILD",
      participations: { some: { personId, role: "CHILD" } },
    },
    include: { participations: true },
  });
  const parentIds = new Set<string>();
  for (const relation of ownRelations) {
    for (const participation of relation.participations) {
      if (participation.role === "PARENT") parentIds.add(participation.personId);
    }
  }
  if (parentIds.size === 0) {
    return NextResponse.json(
      { error: "Aucun parent connu pour cette personne : impossible d'ajouter un frère/une sœur." },
      { status: 400 },
    );
  }

  const sibling = await createPersonFromDraft(treeId, draft, auth.userId);

  const relations = [];
  for (const parentId of parentIds) {
    const relationInput: RelationInput = {
      type: "PARENT_CHILD",
      certainty: "UNKNOWN",
      treeId,
      participations: [
        { personId: parentId, role: "PARENT" },
        { personId: sibling.id, role: "CHILD" },
      ],
    };
    const validation = validateRelation(relationInput);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.errors.join(" ") }, { status: 400 });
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

  return NextResponse.json({ sibling, relations }, { status: 201 });
}
