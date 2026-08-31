import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { parseName, serializeName } from "@/lib/domain/names/persist";

// Restaure la version précédente d'une personne (nouvelle version, pas de
// réécriture). previousValue du dernier Change est réappliqué.
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const person = await prisma.person.findUnique({
    where: { id },
    include: { memberships: { select: { treeId: true } } },
  });
  if (!person) {
    return NextResponse.json(
      { error: "Personne introuvable." },
      { status: 404 },
    );
  }

  // Le dernier change porte la valeur précédente à restaurer.
  const last = await prisma.change.findFirst({
    where: { objectType: "PERSON", objectId: id },
    orderBy: { createdAt: "desc" },
  });

  if (!last || !last.previousValue) {
    return NextResponse.json(
      { error: "Aucune version précédente à restaurer." },
      { status: 400 },
    );
  }

  const previousName = parseName(
    (last.previousValue as { name?: unknown }).name ?? last.previousValue,
  );
  const updated = await prisma.person.update({
    where: { id },
    data: { name: serializeName(previousName) },
  });

  const treeId = person.memberships[0]?.treeId ?? person.id;
  await prisma.change.create({
    data: {
      treeId,
      objectType: "PERSON",
      objectId: id,
      action: "RESTORE",
      actor: "system",
      previousValue: last.newValue as never,
      newValue: serializeName(previousName) as never,
    },
  });

  return NextResponse.json({
    person: {
      id: updated.id,
      slug: updated.slug,
      name: parseName(updated.name),
    },
  });
}