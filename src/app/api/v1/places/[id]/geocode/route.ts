import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import { geocodePlaceName } from "@/lib/domain/places/geocode";

// Résout et met en cache les coordonnées d'un lieu à la demande (carte de
// la fiche personne / carte de chaleur d'un arbre), pour un affichage
// immédiat sans attendre le tour de ce lieu dans le scan en tâche de fond
// (voir `lib/domain/places/scan-places.ts`, qui traite aussi les lieux non
// consultés). Les deux partagent le même throttle/backoff Nominatim
// (`geocode.ts`), donc pas de risque de dépasser la limite de débit à eux
// deux.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const place = await prisma.place.findUnique({ where: { id } });
  if (!place) {
    return NextResponse.json({ error: "Lieu introuvable." }, { status: 404 });
  }

  const auth = await requirePermission(request, place.treeId, PERMISSIONS.VIEW);
  if (auth instanceof NextResponse) return auth;

  // Déjà scanné (avec ou sans résultat) : on ne retente pas Nominatim à
  // chaque affichage, le scan de fond s'en est déjà chargé une fois.
  if (place.scanned) {
    if (place.latitude !== null && place.longitude !== null) {
      return NextResponse.json({ latitude: place.latitude, longitude: place.longitude });
    }
    return NextResponse.json({ error: "Lieu non localisable." }, { status: 404 });
  }

  const result = await geocodePlaceName(place.name);

  // Débit Nominatim dépassé : on ne marque surtout pas le lieu comme
  // scanné (il resterait à tort figé en « non localisé »). Le client peut
  // retenter plus tard ; le scan de fond le reprendra de toute façon.
  if (result.status === "rate-limited") {
    return NextResponse.json({ error: "Limite de débit atteinte, réessayez plus tard." }, { status: 503 });
  }

  await prisma.place.update({
    where: { id },
    data: {
      scanned: true,
      ...(result.status === "found"
        ? {
            latitude: result.coordinates.latitude,
            longitude: result.coordinates.longitude,
            countryCode: result.coordinates.countryCode,
            normalizedName: result.coordinates.displayName,
          }
        : {}),
    },
  });

  if (result.status === "not-found") {
    return NextResponse.json({ error: "Lieu non localisable." }, { status: 404 });
  }
  return NextResponse.json(result.coordinates);
}
