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
    await prisma.person.deleteMany({
      where: { id: { in: createdPersonIds } },
    });
  }

  await prisma.import.update({
    where: { id },
    data: { status: "ROLLED_BACK" },
  });

  return NextResponse.json({ ok: true, rolledBack: createdPersonIds.length });
}