import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

// Modification du titre et/ou du récit d'une histoire.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const story = await prisma.story.findUnique({ where: { id } });
  if (!story) {
    return NextResponse.json({ error: "Histoire introuvable." }, { status: 404 });
  }
  const auth = await requirePermission(request, story.treeId, PERMISSIONS.EDIT);
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => null);
  if (
    typeof body !== "object" ||
    body === null ||
    typeof (body as { body?: unknown }).body !== "string" ||
    (body as { body: string }).body.trim().length === 0
  ) {
    return NextResponse.json({ error: "Récit requis." }, { status: 400 });
  }
  const title = (body as { title?: unknown }).title;

  const updated = await prisma.story.update({
    where: { id },
    data: {
      body: (body as { body: string }).body.trim(),
      title: typeof title === "string" ? title.trim() || null : story.title,
    },
  });

  return NextResponse.json({ story: updated });
}

// Suppression d'une histoire.
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const story = await prisma.story.findUnique({ where: { id } });
  if (!story) {
    return NextResponse.json({ error: "Histoire introuvable." }, { status: 404 });
  }
  const auth = await requirePermission(request, story.treeId, PERMISSIONS.DELETE);
  if (auth instanceof NextResponse) return auth;

  await prisma.story.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
