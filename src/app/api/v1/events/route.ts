import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { validateEvent, type EventInput, type EventType } from "@/lib/domain/events/event";
import { parseEventInput } from "@/lib/domain/events/persist";
import { FACT_TYPES_WITH_PARTNER } from "@/lib/domain/events/fact-groups";
import { isDateRange } from "@/lib/domain/dates/date";
import { parseName } from "@/lib/domain/names/persist";
import { ensureUnionRelation } from "@/lib/domain/relations/ensure-union";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

function serialize(event: {
  id: string;
  type: string;
  title: string | null;
  date: unknown;
  description: string | null;
  place: { id: string; name: string; type: string } | null;
  participations: {
    id: string;
    role: string;
    person: { id: string; slug: string; name: unknown };
  }[];
}) {
  return {
    id: event.id,
    type: event.type,
    title: event.title ?? undefined,
    date: isDateRange(event.date) ? event.date : undefined,
    description: event.description ?? undefined,
    place: event.place,
    participations: event.participations.map((p) => ({
      id: p.id,
      role: p.role,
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

  // Filtre facultatif : ne renvoie que les événements où cette personne
  // participe (voir `GenealogyPersonPanel`, timeline d'un seul individu) —
  // évite de rapatrier tous les événements de l'arbre pour n'en garder que
  // quelques-uns côté client.
  const personId = request.nextUrl.searchParams.get("personId");

  const events = await prisma.event.findMany({
    where: {
      treeId,
      ...(personId ? { participations: { some: { personId } } } : {}),
    },
    include: {
      place: true,
      participations: { include: { person: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ events: events.map(serialize) });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const input = parseEventInput(body);

  if (!input) {
    return NextResponse.json(
      { error: "Événement invalide (type, arbre et personne requis)." },
      { status: 400 },
    );
  }

  const auth = await requirePermission(request, input.treeId, PERMISSIONS.CREATE);
  if (auth instanceof NextResponse) return auth;

  const validation = validateEvent(input as unknown as EventInput);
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

  // La personne principale et les participants doivent appartenir à l'arbre.
  const allIds = [
    input.personId,
    ...input.participants.map((p) => p.personId),
  ];
  const uniqueIds = [...new Set(allIds)];
  const memberships = await prisma.membership.findMany({
    where: { treeId: input.treeId, personId: { in: uniqueIds } },
    select: { personId: true },
  });
  const memberIds = new Set(memberships.map((m) => m.personId));
  const missing = uniqueIds.filter((id) => !memberIds.has(id));
  if (missing.length > 0) {
    return NextResponse.json(
      { error: "Certains participants n'appartiennent pas à cet arbre." },
      { status: 400 },
    );
  }

  const participations = [
    { personId: input.personId, role: "PRIMARY" },
    ...input.participants.map((p) => ({
      personId: p.personId,
      role: p.role,
    })),
  ];

  const event = await prisma.event.create({
    data: {
      treeId: input.treeId,
      type: input.type,
      title: input.title ?? undefined,
      date: input.date ?? undefined,
      placeId: input.placeId ?? undefined,
      description: input.description ?? undefined,
      participations: { create: participations },
    },
    include: {
      place: true,
      participations: { include: { person: true } },
    },
  });

  if (FACT_TYPES_WITH_PARTNER.has(input.type as EventType)) {
    const partner = input.participants.find(
      (p) => p.role === "SPOUSE" && p.personId !== input.personId,
    );
    if (partner) {
      await ensureUnionRelation(input.treeId, input.personId, partner.personId);
    }
  }

  return NextResponse.json({ event: serialize(event) }, { status: 201 });
}