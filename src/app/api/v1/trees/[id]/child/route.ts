import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import { recordChange, CHANGE_ACTIONS } from "@/lib/audit/versioning";
import { OBJECT_TYPES } from "@/lib/domain/changes/change";
import { validateRelation, type RelationInput } from "@/lib/domain/relations/relation";
import { parsePersonDraft } from "@/lib/domain/persons/person-draft";
import { createPersonFromDraft } from "@/lib/domain/persons/create-person";

// Ajout d'un enfant à une personne existante dans l'arbre : crée l'enfant +
// le lien PARENT_CHILD, relié aux DEUX parents dès que possible (jamais à un
// seul si un conjoint est identifiable) :
// - `spouseId` explicite (fourni par le popup, voir `PersonPopup.activeSpouseId`)
//   : le conjoint actuellement affiché à l'écran — utilisé tel quel après
//   vérification qu'une union avec `personId` existe bien, sans ambiguïté
//   possible même si `personId` a plusieurs conjoints connus en base.
// - à défaut, repli sur l'ancien comportement : si la personne a exactement
//   un conjoint connu (union non ambiguë), il est ajouté comme second
//   parent — comme le fait déjà `createTreeFromWizard` pour père+mère à la
//   création de l'arbre. Avec plusieurs conjoints connus et sans `spouseId`
//   explicite, impossible de deviner lequel est actif ; la relation reste
//   alors à un seul parent, modifiable manuellement ensuite.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: treeId } = await params;
  const auth = await requirePermission(request, treeId, PERMISSIONS.CREATE);
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => null);
  const personId = typeof body?.personId === "string" ? body.personId : null;
  const requestedSpouseId = typeof body?.spouseId === "string" ? body.spouseId : null;
  const draft = parsePersonDraft(body?.person ?? null);

  if (!personId || !draft) {
    return NextResponse.json(
      { error: "Enfant invalide (personne et informations requises)." },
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

  const unions = await prisma.relation.findMany({
    where: {
      treeId,
      type: "UNION",
      participations: { some: { personId } },
    },
    include: { participations: true },
  });
  const spouseIds = new Set<string>();
  for (const union of unions) {
    for (const participation of union.participations) {
      if (participation.personId !== personId) spouseIds.add(participation.personId);
    }
  }
  const activeSpouseId = requestedSpouseId && spouseIds.has(requestedSpouseId) ? requestedSpouseId : null;
  const parentIds = [
    personId,
    ...(activeSpouseId ? [activeSpouseId] : spouseIds.size === 1 ? [...spouseIds] : []),
  ];

  const child = await createPersonFromDraft(treeId, draft, auth.userId);

  const relationInput: RelationInput = {
    type: "PARENT_CHILD",
    certainty: "UNKNOWN",
    treeId,
    participations: [
      ...parentIds.map((id) => ({ personId: id, role: "PARENT" as const })),
      { personId: child.id, role: "CHILD" },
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

  return NextResponse.json({ child, relation }, { status: 201 });
}
