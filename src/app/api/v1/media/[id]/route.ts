import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import { deleteMedia, readMedia } from "@/lib/storage/storage";

async function load(request: NextRequest, id: string) {
  const media = await prisma.media.findUnique({ where: { id } });
  if (!media) return null;
  const auth = await requirePermission(request, media.treeId, PERMISSIONS.VIEW);
  if (auth instanceof NextResponse) return null;
  return media;
}

// Accès au fichier, filtré par permission.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const media = await load(request, id);
  if (!media) {
    return NextResponse.json({ error: "Média introuvable." }, { status: 404 });
  }

  const data = await readMedia(media.storageReference).catch(() => null);
  if (!data) {
    return NextResponse.json({ error: "Fichier introuvable." }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": media.mimeType,
      "Content-Length": String(data.length),
      "Cache-Control": "private, max-age=3600",
    },
  });
}

// Suppression : le fichier et la ligne base sont retirés.
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const media = await prisma.media.findUnique({ where: { id } });
  if (!media) {
    return NextResponse.json({ error: "Média introuvable." }, { status: 404 });
  }
  const auth = await requirePermission(request, media.treeId, PERMISSIONS.DELETE);
  if (auth instanceof NextResponse) return auth;

  await deleteMedia(media.storageReference);
  await prisma.media.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}