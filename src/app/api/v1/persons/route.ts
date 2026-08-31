import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import {
  createName,
  type NameInput,
} from "@/lib/domain/names/name";
import {
  parseName,
  parseNameInput,
  serializeName,
} from "@/lib/domain/names/persist";
import { slugify, uniqueSlug } from "@/lib/domain/slugs/slug";
import { recordChange, CHANGE_ACTIONS } from "@/lib/audit/versioning";
import { OBJECT_TYPES } from "@/lib/domain/changes/change";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

export async function GET(request: NextRequest) {
  const treeId = request.nextUrl.searchParams.get("treeId");
  if (!treeId) {
    return NextResponse.json(
      { error: "Le filtre treeId est requis." },
      { status: 400 },
    );
  }
  const auth = await requirePermission(request, treeId, PERMISSIONS.VIEW);
  if (auth instanceof NextResponse) return auth;

  const persons = await prisma.person.findMany({
    where: { memberships: { some: { treeId } } },
    include: { memberships: { select: { treeId: true } } },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({
    persons: persons.map((person) => ({
      id: person.id,
      slug: person.slug,
      name: parseName(person.name),
      treeIds: person.memberships.map((m) => m.treeId),
    })),
  });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const nameInput = parseNameInput(body?.name);
  const treeId = typeof body?.treeId === "string" ? body.treeId : null;

  if (!nameInput) {
    return NextResponse.json(
      { error: "Le nom est requis (prénoms ou nom de famille)." },
      { status: 400 },
    );
  }

  if (!treeId) {
    return NextResponse.json(
      { error: "L'arbre est requis." },
      { status: 400 },
    );
  }

  const auth = await requirePermission(request, treeId, PERMISSIONS.CREATE);
  if (auth instanceof NextResponse) return auth;

  const tree = await prisma.tree.findUnique({ where: { id: treeId } });
  if (!tree) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }

  const name = createName(nameInput as NameInput);
  const slug = await uniqueSlug(slugify(name.displayForm), async (candidate) => {
    const existing = await prisma.person.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    return existing !== null;
  });

  const person = await prisma.person.create({
    data: {
      name: serializeName(name),
      slug,
      memberships: {
        create: [{ treeId }],
      },
    },
    include: { memberships: { select: { treeId: true } } },
  });

  await recordChange({
    treeId,
    objectType: OBJECT_TYPES.PERSON,
    objectId: person.id,
    action: CHANGE_ACTIONS.CREATE,
    actor: auth.userId,
    newValue: { name: serializeName(name) },
  });

  return NextResponse.json(
    {
      person: {
        id: person.id,
        slug: person.slug,
        name: parseName(person.name),
        treeIds: person.memberships.map((m) => m.treeId),
      },
    },
    { status: 201 },
  );
}