import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import { parseName } from "@/lib/domain/names/persist";
import { paginate, parsePageParams } from "@/lib/domain/pagination/pagination";

// Liste paginée (curseur) des personnes d'un arbre, pour les grands arbres.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await requirePermission(request, id, PERMISSIONS.VIEW);
  if (auth instanceof NextResponse) return auth;

  const { cursor, take } = parsePageParams(request.nextUrl.searchParams);

  // On récupère take+1 lignes pour savoir s'il y a une suite.
  const memberships = await prisma.membership.findMany({
    where: {
      treeId: id,
      ...(cursor
        ? { createdAt: { lt: new Date(cursor) } }
        : {}),
    },
    include: { person: true },
    orderBy: { createdAt: "desc" },
    take: take + 1,
  });

  const rows = memberships.map((m) => ({
    id: m.person.id,
    cursorKey: m.createdAt.toISOString(),
    slug: m.person.slug,
    name: parseName(m.person.name),
  }));

  const page = paginate(rows, take);
  return NextResponse.json({
    persons: page.items.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
    })),
    nextCursor: page.nextCursor,
    hasMore: page.hasMore,
  });
}