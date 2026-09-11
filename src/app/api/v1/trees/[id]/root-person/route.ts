import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import { recordChange, CHANGE_ACTIONS } from "@/lib/audit/versioning";
import { OBJECT_TYPES } from "@/lib/domain/changes/change";

// Définit la personne centrale de l'arbre (`Tree.rootPersonId`) : le point de
// départ du voisinage n-2/n+2 chargé initialement sur la page arbre (voir
// `resolveGenealogyCenter`), et désormais indiqué visuellement sur la fiche
// personne (badge) et sur l'arbre généalogique (`PersonBlock.isCenter`).
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: treeId } = await params;
  const auth = await requirePermission(request, treeId, PERMISSIONS.EDIT);
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => null);
  const personId = typeof body?.personId === "string" ? body.personId : null;
  if (!personId) {
    return NextResponse.json({ error: "Personne requise." }, { status: 400 });
  }

  const tree = await prisma.tree.findUnique({ where: { id: treeId } });
  if (!tree) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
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

  const previousRootPersonId = tree.rootPersonId;
  await prisma.tree.update({ where: { id: treeId }, data: { rootPersonId: personId } });

  await recordChange({
    treeId,
    objectType: OBJECT_TYPES.TREE,
    objectId: treeId,
    action: CHANGE_ACTIONS.UPDATE,
    actor: auth.userId,
    previousValue: { rootPersonId: previousRootPersonId },
    newValue: { rootPersonId: personId },
  });

  return NextResponse.json({ ok: true, rootPersonId: personId });
}
