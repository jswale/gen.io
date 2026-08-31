import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { parseName } from "@/lib/domain/names/persist";

function serialize(relation: {
  id: string;
  type: string;
  certainty: string;
  treeId: string;
  participations: {
    id: string;
    role: string;
    sequence: number | null;
    person: { id: string; slug: string; name: unknown };
  }[];
}) {
  return {
    id: relation.id,
    type: relation.type,
    certainty: relation.certainty,
    treeId: relation.treeId,
    participations: relation.participations.map((p) => ({
      id: p.id,
      role: p.role,
      sequence: p.sequence,
      person: {
        id: p.person.id,
        slug: p.person.slug,
        name: parseName(p.person.name),
      },
    })),
  };
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const relation = await prisma.relation.findUnique({
    where: { id },
    include: {
      participations: {
        include: { person: true },
        orderBy: { sequence: "asc" },
      },
    },
  });

  if (!relation) {
    return NextResponse.json(
      { error: "Relation introuvable." },
      { status: 404 },
    );
  }

  return NextResponse.json({ relation: serialize(relation) });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const existing = await prisma.relation.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json(
      { error: "Relation introuvable." },
      { status: 404 },
    );
  }

  await prisma.relation.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}