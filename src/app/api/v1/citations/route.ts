import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { parseCitationInput } from "@/lib/domain/sources/persist";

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

  const citation = await prisma.citation.create({
    data: { sourceId: input.sourceId, location: input.location },
  });

  return NextResponse.json({ citation }, { status: 201 });
}