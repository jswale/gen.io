import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import { parseGedcom } from "@/lib/domain/import-export/gedcom";
import { buildGedcomMergeDiff } from "@/lib/domain/import-export/gedcom-merge";
import type { Prisma } from "@prisma/client";

// Crée une session de fusion GEDCOM : parse le fichier, rapproche ses
// personnes de celles déjà présentes dans l'arbre (voir `gedcom-merge.ts`
// pour les limites actuelles de ce rapprochement), et persiste le résultat
// pour que l'écran de comparaison (`/trees/[slug]/merge-import/[sessionId]`)
// puisse s'appuyer dessus sans re-uploader le fichier.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: treeId } = await params;
  const auth = await requirePermission(request, treeId, PERMISSIONS.CREATE);
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => null);
  const fileName = typeof body?.fileName === "string" && body.fileName.trim() ? body.fileName.trim() : "import.ged";
  const content = typeof body?.content === "string" ? body.content : "";
  if (!content.trim()) {
    return NextResponse.json({ error: "Contenu du fichier requis." }, { status: 400 });
  }
  if (!/^\s*0\s+HEAD/im.test(content)) {
    return NextResponse.json({ error: "Fichier GEDCOM non reconnu." }, { status: 400 });
  }

  const parsed = parseGedcom(content);
  const diff = await buildGedcomMergeDiff(treeId, parsed);

  const session = await prisma.gedcomImportSession.create({
    data: {
      // Id court et préfixé (visible dans l'URL de l'écran de comparaison)
      // plutôt que le cuid par défaut.
      id: `fusion-${randomBytes(6).toString("hex")}`,
      treeId,
      fileName,
      createdBy: auth.userId,
      parsed: parsed as unknown as Prisma.InputJsonValue,
      diff: diff as unknown as Prisma.InputJsonValue,
    },
  });

  return NextResponse.json(
    {
      sessionId: session.id,
      stats: {
        newPersons: diff.newPersonCandidates.length,
        toReview: diff.personDiffs.length,
        identical: diff.identicalCount,
      },
    },
    { status: 201 },
  );
}
