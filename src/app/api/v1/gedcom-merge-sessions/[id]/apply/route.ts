import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import { applyGedcomMerge } from "@/lib/domain/import-export/gedcom-merge-apply";
import type { GedcomParsed } from "@/lib/domain/import-export/gedcom";
import type { GedcomMergeDiff } from "@/lib/domain/import-export/gedcom-merge";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const session = await prisma.gedcomImportSession.findUnique({ where: { id } });
  if (!session) {
    return NextResponse.json({ error: "Session de fusion introuvable." }, { status: 404 });
  }

  const auth = await requirePermission(request, session.treeId, PERMISSIONS.EDIT);
  if (auth instanceof NextResponse) return auth;

  if (session.status !== "PENDING") {
    return NextResponse.json({ error: "Cette fusion a déjà été traitée." }, { status: 409 });
  }

  const body = await request.json().catch(() => null);
  const fieldChoices =
    body && typeof body.fieldChoices === "object" && body.fieldChoices !== null
      ? (body.fieldChoices as Record<string, unknown>)
      : {};
  const sanitizedFieldChoices: Record<string, "existing" | "import"> = {};
  for (const [key, value] of Object.entries(fieldChoices)) {
    if (value === "existing" || value === "import") sanitizedFieldChoices[key] = value;
  }
  const includedTempIds = Array.isArray(body?.includedTempIds)
    ? body.includedTempIds.filter((v: unknown): v is string => typeof v === "string")
    : [];

  const rawMerge =
    body && typeof body.mergeIntoExisting === "object" && body.mergeIntoExisting !== null
      ? (body.mergeIntoExisting as Record<string, unknown>)
      : {};
  const mergeIntoExisting: Record<string, string> = {};
  for (const [tempId, personId] of Object.entries(rawMerge)) {
    if (typeof personId === "string") mergeIntoExisting[tempId] = personId;
  }

  const rawConflicts =
    body && typeof body.parentConflictChoices === "object" && body.parentConflictChoices !== null
      ? (body.parentConflictChoices as Record<string, unknown>)
      : {};
  const parentConflictChoices: Record<string, string> = {};
  for (const [key, personId] of Object.entries(rawConflicts)) {
    if (typeof personId === "string") parentConflictChoices[key] = personId;
  }

  const rawAttach =
    body && typeof body.attachFieldChoices === "object" && body.attachFieldChoices !== null
      ? (body.attachFieldChoices as Record<string, unknown>)
      : {};
  const attachFieldChoices: Record<string, "existing" | "import"> = {};
  for (const [key, value] of Object.entries(rawAttach)) {
    if (value === "existing" || value === "import") attachFieldChoices[key] = value;
  }

  const result = await applyGedcomMerge(
    {
      id: session.id,
      treeId: session.treeId,
      createdBy: session.createdBy,
      parsed: session.parsed as unknown as GedcomParsed,
      diff: session.diff as unknown as GedcomMergeDiff,
    },
    { fieldChoices: sanitizedFieldChoices, includedTempIds, mergeIntoExisting, parentConflictChoices, attachFieldChoices },
  );

  return NextResponse.json(result);
}
