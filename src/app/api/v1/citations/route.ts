import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { parseCitationInput } from "@/lib/domain/sources/persist";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const input = parseCitationInput(body);

  if (!input) {
    return NextResponse.json(
      { error: "Citation invalide (source et emplacement requis)." },
      { status: 400 },
    );
  }

  const source = await prisma.source.findUnique({
    where: { id: input.sourceId },
  });
  if (!source) {
    return NextResponse.json({ error: "Source introuvable." }, { status: 404 });
  }

  const auth = await requirePermission(request, source.treeId, PERMISSIONS.MANAGE_SOURCES);
  if (auth instanceof NextResponse) return auth;

  const citation = await prisma.citation.create({
    data: { sourceId: input.sourceId, location: input.location },
  });

  return NextResponse.json({ citation }, { status: 201 });
}