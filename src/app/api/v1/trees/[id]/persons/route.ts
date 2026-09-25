import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import { parseName } from "@/lib/domain/names/persist";
import { paginate, parsePageParams } from "@/lib/domain/pagination/pagination";
import { matchScore } from "@/lib/domain/search/search";
import { extractEventYears } from "@/lib/domain/persons/event-years";
import { RELATION_ROLES, RELATION_TYPES } from "@/lib/domain/relations/relation";
import { computePersonGenerations, type ParentChildEdge } from "@/lib/domain/genealogy/generations";

// Liste paginée (curseur) des personnes d'un arbre, pour les grands arbres.
// `q` (optionnel) filtre sur le nom dans tout l'arbre — pas seulement dans
// la page déjà chargée par le client — sans tenir compte des accents ni de
// la casse ; tous les mots de la requête doivent figurer dans le nom.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await requirePermission(request, id, PERMISSIONS.VIEW);
  if (auth instanceof NextResponse) return auth;

  const { cursor, take } = parsePageParams(request.nextUrl.searchParams);
  const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  const cursorFilter = cursor ? { createdAt: { lt: new Date(cursor) } } : {};

  // Avec une recherche, le nom (JSON) ne se filtre pas de façon fiable en
  // base : on parcourt d'abord les noms seuls de tout l'arbre, puis on ne
  // charge le détail (faits, générations) que pour la page retenue.
  let matchingMembershipIds: string[] | null = null;
  if (query) {
    const candidates = await prisma.membership.findMany({
      where: { treeId: id, ...cursorFilter },
      select: { id: true, person: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    });
    matchingMembershipIds = candidates
      .filter((m) => matchScore(query, parseName(m.person.name).displayForm) === 1)
      .slice(0, take + 1)
      .map((m) => m.id);
  }

  // On récupère take+1 lignes pour savoir s'il y a une suite.
  const [memberships, parentChildRelations] = await Promise.all([
    prisma.membership.findMany({
      where: {
        treeId: id,
        ...cursorFilter,
        ...(matchingMembershipIds ? { id: { in: matchingMembershipIds } } : {}),
      },
      include: {
        person: { include: { eventParticipations: { include: { event: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: take + 1,
    }),
    // La génération dépend du graphe entier de l'arbre, pas seulement de la
    // page courante : chargée une fois par requête, indépendamment de la
    // pagination.
    prisma.relation.findMany({
      where: { treeId: id, type: RELATION_TYPES.PARENT_CHILD },
      select: { participations: { select: { personId: true, role: true } } },
    }),
  ]);

  const edges: ParentChildEdge[] = [];
  for (const relation of parentChildRelations) {
    const parentIds = relation.participations
      .filter((p) => p.role === RELATION_ROLES.PARENT)
      .map((p) => p.personId);
    const childIds = relation.participations
      .filter((p) => p.role === RELATION_ROLES.CHILD)
      .map((p) => p.personId);
    for (const parentId of parentIds) {
      for (const childId of childIds) edges.push({ parentId, childId });
    }
  }
  const generationByPersonId = computePersonGenerations(edges);

  const rows = memberships.map((m) => {
    const { birthYear, deathYear } = extractEventYears(m.person.eventParticipations);
    return {
      id: m.person.id,
      cursorKey: m.createdAt.toISOString(),
      slug: m.person.slug,
      name: parseName(m.person.name),
      gender: m.person.gender,
      birthYear,
      deathYear,
      generation: generationByPersonId.get(m.person.id) ?? null,
    };
  });

  const page = paginate(rows, take);
  return NextResponse.json({
    persons: page.items.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      gender: r.gender,
      birthYear: r.birthYear,
      deathYear: r.deathYear,
      generation: r.generation,
    })),
    nextCursor: page.nextCursor,
    hasMore: page.hasMore,
  });
}
