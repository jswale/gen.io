import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

// Applique la renommée suggérée par Nominatim (`Place.normalizedName`,
// capturée lors du géocodage — voir `lib/domain/places/geocode.ts`) au nom
// affiché du lieu (`Place.name`). Jamais fait automatiquement : c'est un
// choix explicite de l'utilisateur depuis la liste des lieux.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const place = await prisma.place.findUnique({ where: { id } });
  if (!place) {
    return NextResponse.json({ error: "Lieu introuvable." }, { status: 404 });
  }

  const auth = await requirePermission(request, place.treeId, PERMISSIONS.EDIT);
  if (auth instanceof NextResponse) return auth;

  if (!place.normalizedName) {
    return NextResponse.json({ error: "Aucun nom normalisé disponible." }, { status: 400 });
  }

  const updated = await prisma.place.update({
    where: { id },
    data: { name: place.normalizedName },
  });

  return NextResponse.json({ place: updated });
}
