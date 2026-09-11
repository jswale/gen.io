import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import { recordChange, CHANGE_ACTIONS } from "@/lib/audit/versioning";
import { OBJECT_TYPES } from "@/lib/domain/changes/change";
import { validateRelation, type RelationInput } from "@/lib/domain/relations/relation";
import { parsePersonDraft } from "@/lib/domain/persons/person-draft";
import { createPersonFromDraft } from "@/lib/domain/persons/create-person";

// Ajout d'un conjoint à une personne existante dans l'arbre : crée la
// personne du conjoint + le lien UNION (les deux époux). Miroir de
// `.../parents/route.ts` (père/mère) pour la relation UNION.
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
      { error: "Conjoint invalide (personne et informations requises)." },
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

  const spouse = await createPersonFromDraft(treeId, draft, auth.userId);

  const relationInput: RelationInput = {
    type: "UNION",
    certainty: "UNKNOWN",
    treeId,
    participations: [
      { personId, role: "SPOUSE" },
      { personId: spouse.id, role: "SPOUSE" },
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

  return NextResponse.json({ spouse, relation }, { status: 201 });
}
