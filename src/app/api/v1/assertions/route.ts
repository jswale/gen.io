import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { parseAssertionInput } from "@/lib/domain/sources/persist";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

export async function GET(request: NextRequest) {
  const treeId = request.nextUrl.searchParams.get("treeId");
  const subjectId = request.nextUrl.searchParams.get("subjectId");
  if (!treeId) {
    return NextResponse.json(
      { error: "Le filtre treeId est requis." },
      { status: 400 },
    );
  }
  const auth = await requirePermission(request, treeId, PERMISSIONS.VIEW);
  if (auth instanceof NextResponse) return auth;

  const assertions = await prisma.assertion.findMany({
    where: {
      treeId,
      ...(subjectId ? { subjectId } : {}),
    },
    include: {
      source: true,
      citation: true,
      subject: { select: { id: true, slug: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ assertions });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const input = parseAssertionInput(body);

  if (!input) {
    return NextResponse.json(
      { error: "Assertion invalide (arbre, personne, prédicat, valeur, source et confiance requis)." },
      { status: 400 },
    );
  }

  const auth = await requirePermission(request, input.treeId, PERMISSIONS.EDIT);
  if (auth instanceof NextResponse) return auth;

  const tree = await prisma.tree.findUnique({ where: { id: input.treeId } });
  if (!tree) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }

  // La personne doit appartenir à l'arbre.
  const membership = await prisma.membership.findUnique({
    where: { treeId_personId: { treeId: input.treeId, personId: input.subjectId } },
  });
  if (!membership) {
    return NextResponse.json(
      { error: "La personne n'appartient pas à cet arbre." },
      { status: 400 },
    );
  }

  // La source et la citation doivent appartenir au même arbre.
  const source = await prisma.source.findUnique({
    where: { id: input.sourceId },
  });
  if (!source || source.treeId !== input.treeId) {
    return NextResponse.json(
      { error: "Source introuvable dans cet arbre." },
      { status: 400 },
    );
  }

  if (input.citationId) {
    const citation = await prisma.citation.findUnique({
      where: { id: input.citationId },
    });
    if (!citation || citation.sourceId !== input.sourceId) {
      return NextResponse.json(
        { error: "Citation introuvable pour cette source." },
        { status: 400 },
      );
    }
  }

  const assertion = await prisma.assertion.create({
    data: {
      treeId: input.treeId,
      subjectId: input.subjectId,
      predicate: input.predicate,
      value: input.value,
      sourceId: input.sourceId,
      citationId: input.citationId ?? undefined,
      confidence: input.confidence,
      notes: input.notes ?? undefined,
    },
    include: { source: true, citation: true },
  });

  return NextResponse.json({ assertion }, { status: 201 });
}