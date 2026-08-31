import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { parseName } from "@/lib/domain/names/persist";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

function serialize(change: {
  id: string;
  action: string;
  actor: string | null;
  previousValue: unknown;
  newValue: unknown;
  reason: string | null;
  createdAt: Date;
}) {
  const previous = (change.previousValue as { name?: unknown } | null)?.name;
  const next = (change.newValue as { name?: unknown } | null)?.name;
  return {
    id: change.id,
    action: change.action,
    actor: change.actor,
    createdAt: change.createdAt.toISOString(),
    previousName: previous ? parseName(previous) : undefined,
    newName: next ? parseName(next) : undefined,
  };
}

export async function GET(
  request: NextRequest,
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
  const treeId = person.memberships[0]?.treeId;
  if (!treeId) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }
  const auth = await requirePermission(request, treeId, PERMISSIONS.VIEW);
  if (auth instanceof NextResponse) return auth;

  const changes = await prisma.change.findMany({
    where: { objectType: "PERSON", objectId: id },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ changes: changes.map(serialize) });
}