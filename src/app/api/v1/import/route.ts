import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { hashToken } from "@/lib/security/password";
import { SESSION_COOKIE } from "@/lib/security/auth";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import { parseGedcom } from "@/lib/domain/import-export/gedcom";
import { slugify, uniqueSlug } from "@/lib/domain/slugs/slug";
import { createName } from "@/lib/domain/names/name";
import { serializeName } from "@/lib/domain/names/persist";
import { recordChange, CHANGE_ACTIONS } from "@/lib/audit/versioning";
import { OBJECT_TYPES } from "@/lib/domain/changes/change";

type PreviewPerson = {
  givenNames: string[];
  surnameParts: string[];
  displayForm: string;
  duplicate?: { slug: string; displayForm: string };
};

export async function POST(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  }
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session || session.expiresAt < new Date()) {
    return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const content = typeof body?.content === "string" ? body.content : "";
  const treeId = typeof body?.treeId === "string" ? body.treeId : null;
  const confirm = body?.confirm === true;
  const sourceFile = typeof body?.sourceFile === "string" ? body.sourceFile : "import.ged";

  if (!content.trim() || !treeId) {
    return NextResponse.json(
      { error: "Contenu et arbre requis." },
      { status: 400 },
    );
  }
  const auth = await requirePermission(request, treeId, PERMISSIONS.CREATE);
  if (auth instanceof NextResponse) return auth;

  // Détection du format : GEDCOM (lignes de niveau) sinon JSON.
  const isGedcom = /^\s*0\s/.test(content);
  let parsed: ReturnType<typeof parseGedcom> | null = null;
  if (isGedcom) {
    parsed = parseGedcom(content);
  } else {
    try {
      JSON.parse(content);
      parsed = { persons: [], families: [] }; // JSON brut accepté, mapping fin à étendre
    } catch {
      return NextResponse.json(
        { error: "Format non reconnu (GEDCOM ou JSON attendu)." },
        { status: 400 },
      );
    }
  }

  // Prévisualisation : doublons proposés par nom normalisé, jamais fusionnés.
  const existing = await prisma.person.findMany({
    where: { memberships: { some: { treeId } } },
    select: { slug: true, name: true },
  });
  const existingNormalized = new Map(
    existing.map((p) => {
      const name = createName({
        givenNames: (p.name as { givenNames?: string[] }).givenNames ?? [],
        surnameParts: (p.name as { surnameParts?: string[] }).surnameParts ?? [],
      });
      return [name.normalized, { slug: p.slug, displayForm: name.displayForm }];
    }),
  );

  const preview: PreviewPerson[] = parsed!.persons.map((person) => {
    const name = createName({
      givenNames: person.givenNames,
      surnameParts: person.surnameParts,
    });
    const duplicate = existingNormalized.get(name.normalized);
    return {
      givenNames: person.givenNames,
      surnameParts: person.surnameParts,
      displayForm: name.displayForm,
      ...(duplicate ? { duplicate } : {}),
    };
  });

  if (!confirm) {
    return NextResponse.json({
      format: isGedcom ? "GEDCOM" : "JSON",
      preview,
      warnings: isGedcom ? [] : ["L'import JSON brut est accepté ; le mapping fin sera étendu."],
    });
  }

  // Confirmation : création des personnes manquantes + traçage de l'import.
  const createdPersonIds: string[] = [];
  for (const person of parsed!.persons) {
    const name = createName({
      givenNames: person.givenNames,
      surnameParts: person.surnameParts,
    });
    const duplicate = existingNormalized.get(name.normalized);
    if (duplicate) continue; // proposé, jamais fusionné : on saute

    const slug = await uniqueSlug(slugify(name.displayForm) || "personne", async (candidate) => {
      const found = await prisma.person.findUnique({
        where: { slug: candidate },
        select: { id: true },
      });
      return found !== null;
    });

    const created = await prisma.person.create({
      data: {
        name: serializeName(name),
        slug,
        memberships: { create: [{ treeId }] },
      },
    });
    createdPersonIds.push(created.id);
    existingNormalized.set(name.normalized, { slug, displayForm: name.displayForm });
  }

  const importRecord = await prisma.import.create({
    data: {
      treeId,
      sourceFile,
      importedBy: session.userId,
      importerVersion: "0.9.0",
      mappingVersion: "1",
      status: "CONFIRMED",
      createdPersonIds,
    },
  });

  if (createdPersonIds.length > 0) {
    await recordChange({
      treeId,
      objectType: OBJECT_TYPES.PERSON,
      objectId: importRecord.id,
      action: CHANGE_ACTIONS.CREATE,
      actor: session.userId,
      newValue: { createdPersonIds },
      reason: "Import",
    });
  }

  return NextResponse.json({
    import: { id: importRecord.id, created: createdPersonIds.length, skippedDuplicates: preview.length - createdPersonIds.length },
  }, { status: 201 });
}