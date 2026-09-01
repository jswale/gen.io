import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

export async function GET(request: NextRequest) {
  const treeId = request.nextUrl.searchParams.get("treeId");
  const objectType = request.nextUrl.searchParams.get("objectType");
  const objectId = request.nextUrl.searchParams.get("objectId");
  if (!treeId) {
    return NextResponse.json({ error: "treeId requis." }, { status: 400 });
  }
  const auth = await requirePermission(request, treeId, PERMISSIONS.VIEW);
  if (auth instanceof NextResponse) return auth;

  const comments = await prisma.comment.findMany({
    where: {
      treeId,
      ...(objectType && objectId ? { objectType, objectId } : {}),
    },
    include: { author: { select: { id: true, email: true, displayName: true } } },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({
    comments: comments.map((c) => ({
      id: c.id,
      body: c.body,
      createdAt: c.createdAt.toISOString(),
      author: c.author.displayName ?? c.author.email,
    })),
  });
}

// Un commentaire n'altère pas les faits généalogiques.
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const treeId = typeof body?.treeId === "string" ? body.treeId : null;
  const objectType = typeof body?.objectType === "string" ? body.objectType : null;
  const objectId = typeof body?.objectId === "string" ? body.objectId : null;
  const text = typeof body?.body === "string" ? body.body.trim() : "";

  if (!treeId || !objectType || !objectId || !text) {
    return NextResponse.json({ error: "Champs requis." }, { status: 400 });
  }
  const auth = await requirePermission(request, treeId, PERMISSIONS.EDIT);
  if (auth instanceof NextResponse) return auth;

  const comment = await prisma.comment.create({
    data: { treeId, objectType, objectId, authorId: auth.userId, body: text },
  });

  return NextResponse.json({ comment }, { status: 201 });
}