import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import { recordChange, CHANGE_ACTIONS } from "@/lib/audit/versioning";
import { OBJECT_TYPES } from "@/lib/domain/changes/change";
import {
  normalizeTreeName,
  normalizeTreeSlug,
  TREE_NAME_MAX_LENGTH,
} from "@/lib/domain/trees/tree-name";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await requirePermission(request, id, PERMISSIONS.VIEW);
  if (auth instanceof NextResponse) return auth;

  const tree = await prisma.tree.findUnique({ where: { id } });
  if (!tree) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }

  return NextResponse.json({ tree });
}

// Renommage de l'arbre et/ou changement de son slug (adresse publique
// `/trees/[slug]`), réservés à ses administrateurs (même droit que la page
// Administration). Renommer ne régénère pas le slug : les liens déjà
// partagés restent valides tant que l'administrateur ne le change pas
// explicitement. Un slug déjà pris par un autre arbre est refusé (409).
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await requirePermission(request, id, PERMISSIONS.MANAGE_MEMBERS);
  if (auth instanceof NextResponse) return auth;

  const body = (await request.json().catch(() => null)) as
    | { name?: unknown; slug?: unknown }
    | null;
  if (body?.name === undefined && body?.slug === undefined) {
    return NextResponse.json({ error: "Rien à modifier." }, { status: 400 });
  }

  const name = body.name === undefined ? undefined : normalizeTreeName(body.name);
  if (name === null) {
    return NextResponse.json(
      { error: `Le nom de l'arbre est requis (${TREE_NAME_MAX_LENGTH} caractères au plus).` },
      { status: 400 },
    );
  }
  const slug = body.slug === undefined ? undefined : normalizeTreeSlug(body.slug);
  if (slug === null) {
    return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  }

  const existing = await prisma.tree.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }

  const data: { name?: string; slug?: string } = {};
  if (name !== undefined && name !== existing.name) data.name = name;
  if (slug !== undefined && slug !== existing.slug) {
    const taken = await prisma.tree.findUnique({ where: { slug }, select: { id: true } });
    if (taken) {
      return NextResponse.json(
        { error: "Cette adresse est déjà utilisée par un autre arbre.", code: "SLUG_TAKEN" },
        { status: 409 },
      );
    }
    data.slug = slug;
  }
  if (Object.keys(data).length === 0) return NextResponse.json({ tree: existing });

  const tree = await prisma.tree.update({ where: { id }, data });
  await recordChange({
    treeId: id,
    objectType: OBJECT_TYPES.TREE,
    objectId: id,
    action: CHANGE_ACTIONS.UPDATE,
    actor: auth.userId,
    previousValue: Object.fromEntries(
      Object.keys(data).map((key) => [key, existing[key as keyof typeof data]]),
    ),
    newValue: data,
  });

  return NextResponse.json({ tree });
}

// Suppression définitive : l'arbre et toutes ses données rattachées (relations,
// événements, sources, changements…) sont détruits en cascade. Pas de corbeille :
// aucune restauration possible après coup.
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await requirePermission(request, id, PERMISSIONS.DELETE);
  if (auth instanceof NextResponse) return auth;

  const tree = await prisma.tree.findUnique({ where: { id } });
  if (!tree) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }

  await prisma.tree.delete({ where: { id } });

  return NextResponse.json({ ok: true });
}