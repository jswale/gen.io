import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { isDateRange } from "@/lib/domain/dates/date";
import { parseName } from "@/lib/domain/names/persist";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

function serialize(event: {
  id: string;
  type: string;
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

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const event = await prisma.event.findUnique({
    where: { id },
    include: {
      place: true,
      participations: { include: { person: true } },
    },
  });

  if (!event) {
    return NextResponse.json(
      { error: "Événement introuvable." },
      { status: 404 },
    );
  }
  const auth = await requirePermission(request, event.treeId, PERMISSIONS.VIEW);
  if (auth instanceof NextResponse) return auth;

  return NextResponse.json({ event: serialize(event) });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const existing = await prisma.event.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json(
      { error: "Événement introuvable." },
      { status: 404 },
    );
  }
  const auth = await requirePermission(request, existing.treeId, PERMISSIONS.DELETE);
  if (auth instanceof NextResponse) return auth;

  await prisma.event.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}