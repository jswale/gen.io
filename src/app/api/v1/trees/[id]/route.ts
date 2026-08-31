import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordChange, CHANGE_ACTIONS } from "@/lib/audit/versioning";
import { OBJECT_TYPES } from "@/lib/domain/changes/change";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const tree = await prisma.tree.findUnique({ where: { id } });

  if (!tree || tree.status === "DELETED") {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }

  return NextResponse.json({ tree });
}

// Suppression logique : l'arbre passe en DELETED (corbeille), sans détruire
// ses données. La purge définitive est distincte (à venir itération 5 fin).
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const tree = await prisma.tree.findUnique({ where: { id } });

  if (!tree || tree.status === "DELETED") {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }

  await prisma.tree.update({
    where: { id },
    data: { status: "DELETED", deletedAt: new Date() },
  });

  await recordChange({
    treeId: id,
    objectType: OBJECT_TYPES.TREE,
    objectId: id,
    action: CHANGE_ACTIONS.DELETE,
    previousValue: { status: "ACTIVE" },
    newValue: { status: "DELETED" },
  });

  return NextResponse.json({ ok: true });
}

// Restauration : l'arbre redevient ACTIVE. Nouvelle version (RESTORE),
// jamais de réécriture de l'historique.
export async function PATCH(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const tree = await prisma.tree.findUnique({ where: { id } });

  if (!tree) return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  if (tree.status !== "DELETED") {
    return NextResponse.json(
      { error: "Cet arbre n'est pas dans la corbeille." },
      { status: 400 },
    );
  }

  await prisma.tree.update({
    where: { id },
    data: { status: "ACTIVE", deletedAt: null },
  });

  await recordChange({
    treeId: id,
    objectType: OBJECT_TYPES.TREE,
    objectId: id,
    action: CHANGE_ACTIONS.RESTORE,
    previousValue: { status: "DELETED" },
    newValue: { status: "ACTIVE" },
  });

  return NextResponse.json({ ok: true });
}