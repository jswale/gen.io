import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

// Rejette la renommée suggérée par Nominatim (voir `.../normalize/route.ts`)
// sans y toucher : `normalizedNameDismissed` masque la suggestion côté UI
// même si un futur re-scan renvoie à nouveau le même nom normalisé.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const place = await prisma.place.findUnique({ where: { id } });
  if (!place) {
    return NextResponse.json({ error: "Lieu introuvable." }, { status: 404 });
  }

  const auth = await requirePermission(request, place.treeId, PERMISSIONS.EDIT);
  if (auth instanceof NextResponse) return auth;

  const updated = await prisma.place.update({
    where: { id },
    data: { normalizedNameDismissed: true },
  });

  return NextResponse.json({ place: updated });
}
