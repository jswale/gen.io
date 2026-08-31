import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { parsePlaceInput } from "@/lib/domain/events/persist";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

export async function GET(request: NextRequest) {
  const treeId = request.nextUrl.searchParams.get("treeId");
  if (!treeId) {
    return NextResponse.json(
      { error: "Le filtre treeId est requis." },
      { status: 400 },
    );
  }
  const auth = await requirePermission(request, treeId, PERMISSIONS.VIEW);
  if (auth instanceof NextResponse) return auth;

  const places = await prisma.place.findMany({
    where: { treeId },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ places });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const input = parsePlaceInput(body);

  if (!input) {
    return NextResponse.json(
      { error: "Lieu invalide (arbre, nom et type requis)." },
      { status: 400 },
    );
  }

  const auth = await requirePermission(request, input.treeId, PERMISSIONS.CREATE);
  if (auth instanceof NextResponse) return auth;

  const tree = await prisma.tree.findUnique({ where: { id: input.treeId } });
  if (!tree) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }

  if (input.parentPlaceId) {
    const parent = await prisma.place.findUnique({
      where: { id: input.parentPlaceId },
    });
    if (!parent || parent.treeId !== input.treeId) {
      return NextResponse.json(
        { error: "Lieu parent introuvable dans cet arbre." },
        { status: 400 },
      );
    }
  }

  const place = await prisma.place.create({
    data: {
      treeId: input.treeId,
      name: input.name,
      type: input.type,
      parentPlaceId: input.parentPlaceId ?? undefined,
    },
  });

  return NextResponse.json({ place }, { status: 201 });
}