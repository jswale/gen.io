import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import {
  createName,
  type NameInput,
} from "@/lib/domain/names/name";
import { parseName, parseNameInput, serializeName } from "@/lib/domain/names/persist";
import { recordChange, CHANGE_ACTIONS } from "@/lib/audit/versioning";
import { OBJECT_TYPES } from "@/lib/domain/changes/change";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

async function personWithTree(id: string) {
  return prisma.person.findUnique({
    where: { id },
    include: { memberships: { select: { treeId: true } } },
  });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const person = await personWithTree(id);
  if (!person) {
    return NextResponse.json({ error: "Personne introuvable." }, { status: 404 });
  }
  const treeId = person.memberships[0]?.treeId;
  if (!treeId) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }
  const auth = await requirePermission(request, treeId, PERMISSIONS.VIEW);
  if (auth instanceof NextResponse) return auth;

  return NextResponse.json({
    person: {
      id: person.id,
      slug: person.slug,
      name: parseName(person.name),
      treeIds: person.memberships.map((m) => m.treeId),
    },
  });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const nameInput = parseNameInput(body?.name);

  if (!nameInput) {
    return NextResponse.json(
      { error: "Le nom est requis (prénoms ou nom de famille)." },
      { status: 400 },
    );
  }

  const existing = await personWithTree(id);
  if (!existing) {
    return NextResponse.json({ error: "Personne introuvable." }, { status: 404 });
  }
  const treeId = existing.memberships[0]?.treeId;
  if (!treeId) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }
  const auth = await requirePermission(request, treeId, PERMISSIONS.EDIT);
  if (auth instanceof NextResponse) return auth;

  const name = createName(nameInput as NameInput);
  const previousName = parseName(existing.name);
  const person = await prisma.person.update({
    where: { id },
    data: { name: serializeName(name) },
    include: { memberships: { select: { treeId: true } } },
  });

  await recordChange({
    treeId,
    objectType: OBJECT_TYPES.PERSON,
    objectId: person.id,
    action: CHANGE_ACTIONS.UPDATE,
    actor: auth.userId,
    previousValue: { name: serializeName(previousName) },
    newValue: { name: serializeName(name) },
  });

  return NextResponse.json({
    person: {
      id: person.id,
      name: parseName(person.name),
      treeIds: person.memberships.map((m) => m.treeId),
    },
  });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const existing = await personWithTree(id);
  if (!existing || existing.status === "DELETED") {
    return NextResponse.json({ error: "Personne introuvable." }, { status: 404 });
  }
  const treeId = existing.memberships[0]?.treeId;
  if (!treeId) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }
  const auth = await requirePermission(request, treeId, PERMISSIONS.DELETE);
  if (auth instanceof NextResponse) return auth;

  await prisma.person.update({
    where: { id },
    data: { status: "DELETED", deletedAt: new Date() },
  });

  await recordChange({
    treeId,
    objectType: OBJECT_TYPES.PERSON,
    objectId: id,
    action: CHANGE_ACTIONS.DELETE,
    actor: auth.userId,
    previousValue: { status: "ACTIVE" },
    newValue: { status: "DELETED" },
  });

  return NextResponse.json({ ok: true });
}