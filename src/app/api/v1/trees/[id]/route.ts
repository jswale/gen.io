import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await requirePermission(request, id, PERMISSIONS.VIEW);
  if (auth instanceof NextResponse) return auth;

  const tree = await prisma.tree.findUnique({ where: { id } });
  if (!tree) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }

  return NextResponse.json({ tree });
}

// Suppression définitive : l'arbre et toutes ses données rattachées (relations,
// événements, sources, changements…) sont détruits en cascade. Pas de corbeille :
// aucune restauration possible après coup.
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await requirePermission(request, id, PERMISSIONS.DELETE);
  if (auth instanceof NextResponse) return auth;

  const tree = await prisma.tree.findUnique({ where: { id } });
  if (!tree) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }

  await prisma.tree.delete({ where: { id } });

  return NextResponse.json({ ok: true });
}