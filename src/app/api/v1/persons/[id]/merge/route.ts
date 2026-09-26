import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import {
  loadMergePreview,
  mergePersons,
  parseMergeChoices,
  resolveMergeTree,
} from "@/lib/domain/persons/merge";

// Fusion de doublons : la personne de l'URL est conservée, `otherId` est
// absorbée. Réservée aux rôles pouvant supprimer (la fiche fusionnée disparaît).

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const otherId = request.nextUrl.searchParams.get("otherId") ?? "";
  const tree = await resolveMergeTree(id, otherId);
  if (!tree.ok) return NextResponse.json({ error: tree.error }, { status: tree.status });
  const auth = await requirePermission(request, tree.treeId, PERMISSIONS.DELETE);
  if (auth instanceof NextResponse) return auth;

  const preview = await loadMergePreview(id, otherId);
  if (!preview) return NextResponse.json({ error: "Personne introuvable." }, { status: 404 });
  return NextResponse.json(preview);
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const otherId = typeof body?.otherId === "string" ? body.otherId : "";
  const choices = parseMergeChoices(body?.choices);
  if (!otherId || !choices) {
    return NextResponse.json({ error: "Fusion invalide (personne et choix requis)." }, { status: 400 });
  }
  const tree = await resolveMergeTree(id, otherId);
  if (!tree.ok) return NextResponse.json({ error: tree.error }, { status: tree.status });
  const auth = await requirePermission(request, tree.treeId, PERMISSIONS.DELETE);
  if (auth instanceof NextResponse) return auth;

  const result = await mergePersons({
    treeId: tree.treeId,
    keepId: id,
    otherId,
    choices,
    actor: auth.userId,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true, keepId: result.keepId });
}
