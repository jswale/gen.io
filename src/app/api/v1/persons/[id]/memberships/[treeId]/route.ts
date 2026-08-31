import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; treeId: string }> },
) {
  const { id, treeId } = await params;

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