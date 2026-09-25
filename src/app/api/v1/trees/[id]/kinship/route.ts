import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import { kinshipLabelFromGraph, loadKinshipGraph } from "@/lib/domain/genealogy/load-kinship";

// Libellé de parenté (« Votre père », « Votre tante »…) d'une personne par
// rapport à la personne source de l'arbre (`Tree.rootPersonId` — même
// racine que la numérotation Sosa, voir `loadTreeSosaNumbers`), affiché
// dans le panneau latéral de l'arbre (`GenealogyPersonPanel`). Sans souche
// définie pour cet arbre, aucun lien n'est calculable : `label: null`.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: treeId } = await params;
  const auth = await requirePermission(request, treeId, PERMISSIONS.VIEW);
  if (auth instanceof NextResponse) return auth;

  const personId = request.nextUrl.searchParams.get("personId");
  if (!personId) {
    return NextResponse.json({ error: "personId requis." }, { status: 400 });
  }

  const tree = await prisma.tree.findUnique({ where: { id: treeId } });
  if (!tree) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }
  if (!tree.rootPersonId) {
    return NextResponse.json({ label: null });
  }

  const graph = await loadKinshipGraph(treeId);
  const label = kinshipLabelFromGraph(graph, tree.rootPersonId, personId);

  return NextResponse.json({ label });
}
