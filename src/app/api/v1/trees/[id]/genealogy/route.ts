import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import {
  fetchGenealogyNeighborhood,
  fetchEntireGenealogy,
  resolveGenealogyCenter,
  DEFAULT_ANCESTOR_DEPTH,
  DEFAULT_DESCENDANT_DEPTH,
  MAX_DEPTH,
} from "@/lib/domain/genealogy/fetch-neighborhood";

function parseDepth(raw: string | null, fallback: number): number {
  if (raw === null) return fallback;
  const parsed = parseInt(raw, 10);
  if (Number.isNaN(parsed)) return fallback;
  return Math.min(Math.max(parsed, 0), MAX_DEPTH);
}

// Voisinage borné de l'arbre généalogique (itération 15) : quelques
// générations autour d'une personne centrale, avec indicateurs de frontière
// pour l'extension asynchrone au clic. Même route pour le chargement
// initial (sans `personId`, centrée sur la personne souche de l'arbre) et
// pour chaque extension (personId = bloc en bordure, profondeur limitée à
// la direction demandée).
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: treeId } = await params;
  const auth = await requirePermission(request, treeId, PERMISSIONS.VIEW);
  if (auth instanceof NextResponse) return auth;

  const searchParams = request.nextUrl.searchParams;

  const tree = await prisma.tree.findUnique({ where: { id: treeId } });
  if (!tree) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }

  // « Afficher tout » : demande explicite de l'utilisateur sur l'arbre
  // affiché, indépendante du chargement borné par défaut.
  if (searchParams.get("all")) {
    return NextResponse.json(await fetchEntireGenealogy(treeId));
  }

  const up = parseDepth(searchParams.get("up"), DEFAULT_ANCESTOR_DEPTH);
  const down = parseDepth(searchParams.get("down"), DEFAULT_DESCENDANT_DEPTH);
  const requestedPersonId = searchParams.get("personId");

  const centerId =
    requestedPersonId ?? (await resolveGenealogyCenter(treeId, tree.rootPersonId));

  if (!centerId) {
    return NextResponse.json({
      centerId: null,
      persons: [],
      relations: [],
      boundary: {},
      totalPersons: 0,
    });
  }

  const membership = await prisma.membership.findUnique({
    where: { treeId_personId: { treeId, personId: centerId } },
  });
  if (!membership) {
    return NextResponse.json(
      { error: "Personne introuvable dans cet arbre." },
      { status: 404 },
    );
  }

  const neighborhood = await fetchGenealogyNeighborhood(treeId, centerId, up, down);
  return NextResponse.json(neighborhood);
}
