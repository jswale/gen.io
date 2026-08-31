import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS, isTreeRole, type TreeRole } from "@/lib/domain/permissions/permissions";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await requirePermission(request, id, PERMISSIONS.MANAGE_MEMBERS);
  if (auth instanceof NextResponse) return auth;

  const members = await prisma.treeMember.findMany({
    where: { treeId: id },
    include: { user: { select: { id: true, email: true, displayName: true } } },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({
    members: members.map((m) => ({
      userId: m.userId,
      email: m.user.email,
      displayName: m.user.displayName,
      role: m.role,
    })),
  });
}

// Ajoute un membre existant (par e-mail) avec un rôle.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await requirePermission(request, id, PERMISSIONS.MANAGE_MEMBERS);
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => null);
  const email =
    typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const role = body?.role;
  if (!email || !isTreeRole(role)) {
    return NextResponse.json(
      { error: "E-mail et rôle valides requis." },
      { status: 400 },
    );
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return NextResponse.json(
      { error: "Aucun compte avec cette adresse." },
      { status: 404 },
    );
  }

  const existing = await prisma.treeMember.findUnique({
    where: { treeId_userId: { treeId: id, userId: user.id } },
  });
  if (existing) {
    return NextResponse.json(
      { error: "Cette personne est déjà membre." },
      { status: 409 },
    );
  }

  await prisma.treeMember.create({
    data: { treeId: id, userId: user.id, role: role as TreeRole },
  });

  return NextResponse.json({ ok: true }, { status: 201 });
}