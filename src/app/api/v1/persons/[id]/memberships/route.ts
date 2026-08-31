import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const treeId = typeof body?.treeId === "string" ? body.treeId : null;

  if (!treeId) {
    return NextResponse.json(
      { error: "L'arbre est requis." },
      { status: 400 },
    );
  }
  const auth = await requirePermission(request, treeId, PERMISSIONS.EDIT);
  if (auth instanceof NextResponse) return auth;

  const person = await prisma.person.findUnique({ where: { id } });
  if (!person) {
    return NextResponse.json(
      { error: "Personne introuvable." },
      { status: 404 },
    );
  }

  const tree = await prisma.tree.findUnique({ where: { id: treeId } });
  if (!tree) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }

  await prisma.membership.upsert({
    where: { treeId_personId: { treeId, personId: id } },
    create: { treeId, personId: id },
    update: {},
  });

  return NextResponse.json({ ok: true }, { status: 201 });
}