import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

// Modification de la valeur (référence) d'une assertion.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const assertion = await prisma.assertion.findUnique({ where: { id } });
  if (!assertion) {
    return NextResponse.json({ error: "Assertion introuvable." }, { status: 404 });
  }
  const auth = await requirePermission(request, assertion.treeId, PERMISSIONS.EDIT);
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => null);
  if (
    typeof body !== "object" ||
    body === null ||
    typeof (body as { value?: unknown }).value !== "string" ||
    (body as { value: string }).value.trim().length === 0
  ) {
    return NextResponse.json({ error: "Valeur requise." }, { status: 400 });
  }

  const updated = await prisma.assertion.update({
    where: { id },
    data: { value: (body as { value: string }).value.trim() },
    include: { source: true, citation: true },
  });

  return NextResponse.json({ assertion: updated });
}

// Suppression d'une assertion.
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const assertion = await prisma.assertion.findUnique({ where: { id } });
  if (!assertion) {
    return NextResponse.json({ error: "Assertion introuvable." }, { status: 404 });
  }
  const auth = await requirePermission(request, assertion.treeId, PERMISSIONS.DELETE);
  if (auth instanceof NextResponse) return auth;

  await prisma.assertion.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
