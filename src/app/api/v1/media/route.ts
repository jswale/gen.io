import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import {
  isMediaSensitivity,
  isMediaVisibility,
  mediaTypeFromMime,
  sha256,
} from "@/lib/domain/media/media";
import {
  makeStorageReference,
  storeMedia,
} from "@/lib/storage/storage";
import path from "node:path";

export async function GET(request: NextRequest) {
  const treeId = request.nextUrl.searchParams.get("treeId");
  const personId = request.nextUrl.searchParams.get("personId");
  if (!treeId) {
    return NextResponse.json(
      { error: "Le filtre treeId est requis." },
      { status: 400 },
    );
  }
  const auth = await requirePermission(request, treeId, PERMISSIONS.VIEW);
  if (auth instanceof NextResponse) return auth;

  const media = await prisma.media.findMany({
    where: {
      treeId,
      ...(personId ? { personId } : {}),
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ media });
}

export async function POST(request: NextRequest) {
  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: "Corps invalide." }, { status: 400 });
  }

  const treeId = formData.get("treeId");
  const personId = formData.get("personId");
  const eventId = formData.get("eventId");
  const title = formData.get("title");
  const visibility = formData.get("visibility");
  const sensitivity = formData.get("sensitivity");
  const file = formData.get("file");

  if (typeof treeId !== "string" || !treeId) {
    return NextResponse.json({ error: "Arbre requis." }, { status: 400 });
  }
  const auth = await requirePermission(request, treeId, PERMISSIONS.CREATE);
  if (auth instanceof NextResponse) return auth;

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Fichier requis." }, { status: 400 });
  }

  if (typeof eventId === "string" && eventId) {
    const event = await prisma.event.findUnique({ where: { id: eventId } });
    if (!event || event.treeId !== treeId) {
      return NextResponse.json(
        { error: "Événement introuvable dans cet arbre." },
        { status: 400 },
      );
    }
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const checksum = sha256(bytes);
  const ext = path.extname(file.name);
  const storageReference = makeStorageReference(checksum, ext);
  await storeMedia(storageReference, bytes);

  const media = await prisma.media.create({
    data: {
      treeId,
      type: mediaTypeFromMime(file.type),
      filename: file.name,
      mimeType: file.type,
      size: bytes.length,
      checksum,
      storageReference,
      ...(typeof personId === "string" && personId
        ? { personId }
        : {}),
      ...(typeof eventId === "string" && eventId
        ? { eventId }
        : {}),
      ...(typeof title === "string" && title.trim()
        ? { title: title.trim() }
        : {}),
      ...(typeof visibility === "string" && isMediaVisibility(visibility)
        ? { visibility }
        : {}),
      ...(typeof sensitivity === "string" && isMediaSensitivity(sensitivity)
        ? { sensitivity }
        : {}),
    },
  });

  return NextResponse.json({ media }, { status: 201 });
}