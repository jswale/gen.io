import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; treeId: string }> },
) {
  const { id, treeId } = await params;

  const auth = await requirePermission(request, treeId, PERMISSIONS.EDIT);
  if (auth instanceof NextResponse) return auth;

  const membership = await prisma.membership.findUnique({
    where: { treeId_personId: { treeId, personId: id } },
  });
  if (!membership) {
    return NextResponse.json(
      { error: "Cette personne n'appartient pas à cet arbre." },
      { status: 404 },
    );
  }

  await prisma.membership.delete({ where: { id: membership.id } });
  return NextResponse.json({ ok: true });
}