import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

// Annule un import : supprime les personnes qu'il a créées (rollback), sans
// toucher aux données préexistantes ni aux doublons proposés (non créés).
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const importRecord = await prisma.import.findUnique({ where: { id } });
  if (!importRecord) {
    return NextResponse.json({ error: "Import introuvable." }, { status: 404 });
  }
  const auth = await requirePermission(request, importRecord.treeId, PERMISSIONS.DELETE);
  if (auth instanceof NextResponse) return auth;

  if (importRecord.status === "ROLLED_BACK") {
    return NextResponse.json(
      { error: "Cet import a déjà été annulé." },
      { status: 400 },
    );
  }

  const createdPersonIds = (importRecord.createdPersonIds as string[]) ?? [];
  if (createdPersonIds.length > 0) {
    // Relations touchées par au moins une personne créée par cet import :
    // repérées AVANT suppression, car `Person.deleteMany` cascade la
    // suppression de leurs `RelationParticipation` (mais pas de la
    // `Relation` elle-même, qui peut rester avec moins de 2 participants —
    // invalide selon `validateRelation` — si l'autre participant est un
    // doublon préexistant non supprimé, ou disparaître entièrement sinon).
    const touchedRelationIds = [
      ...new Set(
        (
          await prisma.relationParticipation.findMany({
            where: { personId: { in: createdPersonIds } },
            select: { relationId: true },
          })
        ).map((p) => p.relationId),
      ),
    ];

    await prisma.person.deleteMany({
      where: { id: { in: createdPersonIds } },
    });

    if (touchedRelationIds.length > 0) {
      const remaining = await prisma.relation.findMany({
        where: { id: { in: touchedRelationIds } },
        select: { id: true, _count: { select: { participations: true } } },
      });
      const orphanedIds = remaining
        .filter((r) => r._count.participations < 2)
        .map((r) => r.id);
      if (orphanedIds.length > 0) {
        await prisma.relation.deleteMany({ where: { id: { in: orphanedIds } } });
      }
    }
  }

  await prisma.import.update({
    where: { id },
    data: { status: "ROLLED_BACK" },
  });

  return NextResponse.json({ ok: true, rolledBack: createdPersonIds.length });
}