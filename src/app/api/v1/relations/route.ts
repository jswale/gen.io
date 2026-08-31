import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { validateRelation, type RelationInput } from "@/lib/domain/relations/relation";
import { parseRelationInput } from "@/lib/domain/relations/persist";
import { parseName } from "@/lib/domain/names/persist";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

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

  const relations = await prisma.relation.findMany({
    where: { treeId },
    include: {
      participations: {
        include: { person: true },
        orderBy: { sequence: "asc" },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ relations: relations.map(serialize) });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const input = parseRelationInput(body);

  if (!input) {
    return NextResponse.json(
      { error: "Relation invalide (type, certitude, arbre et participants requis)." },
      { status: 400 },
    );
  }

  const auth = await requirePermission(request, input.treeId, PERMISSIONS.CREATE);
  if (auth instanceof NextResponse) return auth;

  const validation = validateRelation(input as RelationInput);
  if (!validation.ok) {
    return NextResponse.json(
      { error: validation.errors.join(" ") },
      { status: 400 },
    );
  }

  const tree = await prisma.tree.findUnique({ where: { id: input.treeId } });
  if (!tree) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }

  // Les participants doivent appartenir à l'arbre.
  const personIds = input.participations.map((p) => p.personId);
  const memberships = await prisma.membership.findMany({
    where: { treeId: input.treeId, personId: { in: personIds } },
    select: { personId: true },
  });
  const memberIds = new Set(memberships.map((m) => m.personId));
  const missing = personIds.filter((id) => !memberIds.has(id));
  if (missing.length > 0) {
    return NextResponse.json(
      { error: "Certains participants n'appartiennent pas à cet arbre." },
      { status: 400 },
    );
  }

  const relation = await prisma.relation.create({
    data: {
      treeId: input.treeId,
      type: input.type,
      certainty: input.certainty,
      participations: {
        create: input.participations.map((p) => ({
          personId: p.personId,
          role: p.role,
          sequence: p.sequence ?? null,
        })),
      },
    },
    include: {
      participations: {
        include: { person: true },
        orderBy: { sequence: "asc" },
      },
    },
  });

  return NextResponse.json({ relation: serialize(relation) }, { status: 201 });
}