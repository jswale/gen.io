import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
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
import { isDateRange, type DateRange } from "@/lib/domain/dates/date";
import { isLiving } from "@/lib/domain/security/living";
import { EVENT_TYPES } from "@/lib/domain/events/event";
import { isGender } from "@/lib/domain/persons/gender";
import { PLACE_TYPES } from "@/lib/domain/places/place";

async function personWithTree(id: string) {
  return prisma.person.findUnique({
    where: { id },
    include: { memberships: { select: { treeId: true } } },
  });
}

/** Date/lieu de naissance et de décès (pour le popup de l'arbre
 * généalogique — voir `PersonPopup`) : dérivés des événements BIRTH/DEATH,
 * comme la fiche personne complète (`/people/[slug]`), pas stockés
 * directement sur `Person`. */
async function birthAndDeathOf(
  personId: string,
): Promise<{
  birth?: { date?: DateRange; place?: string };
  death?: { date?: DateRange; place?: string };
  living: boolean;
}> {
  const participations = await prisma.eventParticipation.findMany({
    where: { personId },
    include: { event: { include: { place: true } } },
  });
  const eventTypes = participations.map((p) => p.event.type);
  const birthEvent = participations.find((p) => p.event.type === EVENT_TYPES.BIRTH)?.event;
  const deathEvent = participations.find((p) => p.event.type === EVENT_TYPES.DEATH)?.event;
  return {
    ...(birthEvent
      ? {
          birth: {
            ...(isDateRange(birthEvent.date) ? { date: birthEvent.date } : {}),
            ...(birthEvent.place ? { place: birthEvent.place.name } : {}),
          },
        }
      : {}),
    ...(deathEvent
      ? {
          death: {
            ...(isDateRange(deathEvent.date) ? { date: deathEvent.date } : {}),
            ...(deathEvent.place ? { place: deathEvent.place.name } : {}),
          },
        }
      : {}),
    living: isLiving({ eventTypes, assertionPredicates: [] }),
  };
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

  const { birth, death, living } = await birthAndDeathOf(person.id);

  return NextResponse.json({
    person: {
      id: person.id,
      slug: person.slug,
      name: parseName(person.name),
      gender: person.gender,
      treeIds: person.memberships.map((m) => m.treeId),
      birth,
      death,
      living,
      // Photo de profil choisie explicitement (voir PersonPortraitPicker) —
      // jamais déduite automatiquement de la première photo trouvée.
      photoMediaId: person.portraitMediaId ?? undefined,
    },
  });
}

/**
 * Crée/met à jour/supprime l'événement BIRTH ou DEATH d'une personne à
 * partir d'une date/lieu facultatifs (modification rapide depuis le popup
 * généalogique — voir `PersonPopup`) : au plus un événement de ce type par
 * personne ici (contrairement à `Timeline`, qui peut en afficher plusieurs
 * saisis manuellement) — on réutilise le premier trouvé plutôt que d'en
 * empiler un nouveau à chaque modification. Ni date ni lieu renseignés et un
 * événement existe déjà : il est supprimé (l'utilisateur a effacé les deux
 * champs, intentionnellement).
 */
async function upsertLifeEvent(
  treeId: string,
  personId: string,
  type: string,
  date: DateRange | undefined,
  placeName: string | undefined,
  actorId: string,
): Promise<void> {
  const existingEvent = await prisma.event.findFirst({
    where: { treeId, type, participations: { some: { personId } } },
  });

  if (!date && !placeName) {
    if (existingEvent) {
      await prisma.event.delete({ where: { id: existingEvent.id } });
      await recordChange({
        treeId,
        objectType: OBJECT_TYPES.EVENT,
        objectId: existingEvent.id,
        action: CHANGE_ACTIONS.DELETE,
        actor: actorId,
        previousValue: { type, date: existingEvent.date },
      });
    }
    return;
  }

  let placeId: string | undefined;
  if (placeName) {
    const existingPlace = await prisma.place.findFirst({ where: { treeId, name: placeName } });
    placeId = existingPlace
      ? existingPlace.id
      : (await prisma.place.create({ data: { treeId, name: placeName, type: PLACE_TYPES.CITY } })).id;
  }

  if (existingEvent) {
    const previousValue = { type, date: existingEvent.date, placeId: existingEvent.placeId };
    const updated = await prisma.event.update({
      where: { id: existingEvent.id },
      data: { date: date ?? Prisma.JsonNull, placeId: placeId ?? null },
    });
    await recordChange({
      treeId,
      objectType: OBJECT_TYPES.EVENT,
      objectId: updated.id,
      action: CHANGE_ACTIONS.UPDATE,
      actor: actorId,
      previousValue,
      newValue: { type, date: updated.date, placeId: updated.placeId },
    });
  } else {
    const created = await prisma.event.create({
      data: {
        treeId,
        type,
        date,
        placeId,
        participations: { create: [{ personId, role: "PRIMARY" }] },
      },
    });
    await recordChange({
      treeId,
      objectType: OBJECT_TYPES.EVENT,
      objectId: created.id,
      action: CHANGE_ACTIONS.CREATE,
      actor: actorId,
      newValue: { type, date: created.date, placeId: created.placeId },
    });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  // Le nom n'est requis que s'il est fourni : une modification partielle
  // (ex. juste la photo de profil, voir PersonPortraitPicker) ne doit pas
  // avoir à renvoyer le nom actuel.
  const nameInput = body?.name !== undefined ? parseNameInput(body.name) : undefined;

  if (body?.name !== undefined && !nameInput) {
    return NextResponse.json(
      { error: "Le nom est requis (prénoms ou nom de famille)." },
      { status: 400 },
    );
  }
  // Champs facultatifs de la modification rapide (voir `PersonPopup` et
  // `EditPersonModal`) : absents, ils ne changent rien.
  if (body?.gender !== undefined && !isGender(body.gender)) {
    return NextResponse.json({ error: "Genre invalide." }, { status: 400 });
  }
  if (
    body?.portraitMediaId !== undefined &&
    body.portraitMediaId !== null &&
    typeof body.portraitMediaId !== "string"
  ) {
    return NextResponse.json({ error: "Photo de profil invalide." }, { status: 400 });
  }
  if (body?.birthDate !== undefined && body.birthDate !== null && !isDateRange(body.birthDate)) {
    return NextResponse.json({ error: "Date de naissance invalide." }, { status: 400 });
  }
  if (body?.deathDate !== undefined && body.deathDate !== null && !isDateRange(body.deathDate)) {
    return NextResponse.json({ error: "Date de décès invalide." }, { status: 400 });
  }
  if (body?.birthPlace !== undefined && body.birthPlace !== null && typeof body.birthPlace !== "string") {
    return NextResponse.json({ error: "Lieu de naissance invalide." }, { status: 400 });
  }
  if (body?.deathPlace !== undefined && body.deathPlace !== null && typeof body.deathPlace !== "string") {
    return NextResponse.json({ error: "Lieu de décès invalide." }, { status: 400 });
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

  if (body?.portraitMediaId) {
    const portraitMedia = await prisma.media.findUnique({ where: { id: body.portraitMediaId } });
    if (!portraitMedia || portraitMedia.treeId !== treeId || portraitMedia.type !== "PHOTO") {
      return NextResponse.json({ error: "Photo de profil introuvable dans cet arbre." }, { status: 400 });
    }
  }

  const name = nameInput ? createName(nameInput as NameInput) : undefined;
  const previousName = parseName(existing.name);
  const gender = isGender(body?.gender) ? body.gender : undefined;
  const person = await prisma.person.update({
    where: { id },
    data: {
      ...(name ? { name: serializeName(name) } : {}),
      ...(gender ? { gender } : {}),
      ...(body?.portraitMediaId !== undefined ? { portraitMediaId: body.portraitMediaId || null } : {}),
    },
    include: { memberships: { select: { treeId: true } } },
  });

  if (name) {
    await recordChange({
      treeId,
      objectType: OBJECT_TYPES.PERSON,
      objectId: person.id,
      action: CHANGE_ACTIONS.UPDATE,
      actor: auth.userId,
      previousValue: { name: serializeName(previousName), gender: existing.gender },
      newValue: { name: serializeName(name), gender: person.gender },
    });
  }

  if (body?.birthDate !== undefined || body?.birthPlace !== undefined) {
    await upsertLifeEvent(
      treeId,
      id,
      EVENT_TYPES.BIRTH,
      body.birthDate ?? undefined,
      body.birthPlace || undefined,
      auth.userId,
    );
  }
  if (body?.deathDate !== undefined || body?.deathPlace !== undefined) {
    await upsertLifeEvent(
      treeId,
      id,
      EVENT_TYPES.DEATH,
      body.deathDate ?? undefined,
      body.deathPlace || undefined,
      auth.userId,
    );
  }

  return NextResponse.json({
    person: {
      id: person.id,
      slug: person.slug,
      name: parseName(person.name),
      gender: person.gender,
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