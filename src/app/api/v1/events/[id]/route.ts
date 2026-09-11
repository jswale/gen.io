import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { isDateRange } from "@/lib/domain/dates/date";
import { parseName } from "@/lib/domain/names/persist";
import { isEventType, isEventRole, type EventType } from "@/lib/domain/events/event";
import { FACT_TYPES_WITH_PARTNER } from "@/lib/domain/events/fact-groups";
import { ensureUnionRelation } from "@/lib/domain/relations/ensure-union";
import { recordChange, CHANGE_ACTIONS } from "@/lib/audit/versioning";
import { OBJECT_TYPES } from "@/lib/domain/changes/change";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import { deleteMedia } from "@/lib/storage/storage";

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

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await request.json().catch(() => null);

  if (typeof body?.type !== "string" || !isEventType(body.type)) {
    return NextResponse.json({ error: "Type d'événement inconnu." }, { status: 400 });
  }
  if (body.date !== undefined && body.date !== null && !isDateRange(body.date)) {
    return NextResponse.json({ error: "Date invalide." }, { status: 400 });
  }
  if (body.title !== undefined && body.title !== null && typeof body.title !== "string") {
    return NextResponse.json({ error: "Nom du fait invalide." }, { status: 400 });
  }
  if (
    body.description !== undefined &&
    body.description !== null &&
    typeof body.description !== "string"
  ) {
    return NextResponse.json({ error: "Description invalide." }, { status: 400 });
  }
  if (body.placeId !== undefined && body.placeId !== null && typeof body.placeId !== "string") {
    return NextResponse.json({ error: "Lieu invalide." }, { status: 400 });
  }
  let participants: { personId: string; role: string }[] | undefined;
  if (body.participants !== undefined) {
    if (!Array.isArray(body.participants)) {
      return NextResponse.json({ error: "Participants invalides." }, { status: 400 });
    }
    participants = [];
    for (const item of body.participants) {
      if (
        typeof item !== "object" ||
        item === null ||
        typeof item.personId !== "string" ||
        !isEventRole(item.role)
      ) {
        return NextResponse.json({ error: "Participants invalides." }, { status: 400 });
      }
      participants.push({ personId: item.personId, role: item.role });
    }
  }

  const existing = await prisma.event.findUnique({
    where: { id },
    include: { participations: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Événement introuvable." }, { status: 404 });
  }
  const auth = await requirePermission(request, existing.treeId, PERMISSIONS.EDIT);
  if (auth instanceof NextResponse) return auth;

  const primary = existing.participations.find((p) => p.role === "PRIMARY");

  if (participants) {
    // Le·s participant·e·s doivent appartenir à l'arbre.
    const memberships = await prisma.membership.findMany({
      where: { treeId: existing.treeId, personId: { in: participants.map((p) => p.personId) } },
      select: { personId: true },
    });
    const memberIds = new Set(memberships.map((m) => m.personId));
    const missing = participants.filter((p) => !memberIds.has(p.personId));
    if (missing.length > 0) {
      return NextResponse.json(
        { error: "Certains participants n'appartiennent pas à cet arbre." },
        { status: 400 },
      );
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (participants) {
      // On ne touche jamais au participant PRIMARY : seuls les autres
      // (conjoint·e, personne associée…) sont remplacés.
      await tx.eventParticipation.deleteMany({
        where: { eventId: id, role: { not: "PRIMARY" } },
      });
      if (participants.length > 0) {
        await tx.eventParticipation.createMany({
          data: participants.map((p) => ({ eventId: id, personId: p.personId, role: p.role })),
        });
      }
    }

    return tx.event.update({
      where: { id },
      data: {
        type: body.type,
        title: body.title === undefined ? undefined : (body.title || null),
        date: body.date === undefined ? undefined : (body.date ?? Prisma.JsonNull),
        placeId: body.placeId === undefined ? undefined : (body.placeId || null),
        description: body.description === undefined ? undefined : (body.description || null),
      },
      include: {
        place: true,
        participations: { include: { person: true } },
      },
    });
  });

  if (primary && FACT_TYPES_WITH_PARTNER.has(body.type as EventType)) {
    const partner = updated.participations.find(
      (p) => p.role === "SPOUSE" && p.personId !== primary.personId,
    );
    if (partner) {
      await ensureUnionRelation(existing.treeId, primary.personId, partner.personId);
    }
  }

  await recordChange({
    treeId: existing.treeId,
    objectType: OBJECT_TYPES.EVENT,
    objectId: id,
    action: CHANGE_ACTIONS.UPDATE,
    actor: auth.userId,
    previousValue: {
      type: existing.type,
      title: existing.title,
      date: existing.date,
      placeId: existing.placeId,
      description: existing.description,
    },
    newValue: {
      type: updated.type,
      title: updated.title,
      date: updated.date,
      placeId: updated.placeId,
      description: updated.description,
    },
  });

  return NextResponse.json({ event: serialize(updated) });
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

  // Supprimer un fait supprime aussi ses fichiers multimédias (photos,
  // documents…) — pas seulement leur lien vers l'événement — pour ne pas
  // laisser de fichiers orphelins. C'est irréversible, à confirmer côté UI.
  const media = await prisma.media.findMany({ where: { eventId: id } });
  if (media.length > 0) {
    await Promise.all(media.map((item) => deleteMedia(item.storageReference).catch(() => {})));
    const mediaIds = media.map((item) => item.id);
    await prisma.person.updateMany({
      where: { portraitMediaId: { in: mediaIds } },
      data: { portraitMediaId: null },
    });
    await prisma.media.deleteMany({ where: { id: { in: mediaIds } } });
  }

  await prisma.event.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}