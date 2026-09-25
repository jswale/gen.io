import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import { RELATION_CERTAINTY } from "@/lib/domain/relations/relation";

// Marque une relation de certitude inconnue comme confirmée (voir la liste
// « Relations à confirmer » de l'aperçu de l'arbre). Jamais fait
// automatiquement : c'est un choix explicite de l'utilisateur, après avoir
// vérifié les personnes concernées.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const relation = await prisma.relation.findUnique({ where: { id } });
  if (!relation) {
    return NextResponse.json({ error: "Relation introuvable." }, { status: 404 });
  }

  const auth = await requirePermission(request, relation.treeId, PERMISSIONS.EDIT);
  if (auth instanceof NextResponse) return auth;

  const updated = await prisma.relation.update({
    where: { id },
    data: { certainty: RELATION_CERTAINTY.HIGH },
  });

  return NextResponse.json({ relation: updated });
}
