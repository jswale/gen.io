import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { hashToken } from "@/lib/security/password";
import { SESSION_COOKIE } from "@/lib/security/auth";
import { parseName } from "@/lib/domain/names/persist";
import { matchScore, tokenize } from "@/lib/domain/search/search";
import { isDateRange } from "@/lib/domain/dates/date";

export async function GET(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  }
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session || session.expiresAt < new Date()) {
    return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  }

  const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  const treeId = request.nextUrl.searchParams.get("treeId");
  const type = request.nextUrl.searchParams.get("type") ?? "person";

  // L'utilisateur cherche dans ses arbres (dont il est membre) ainsi que dans
  // tous les arbres publics.
  const memberTrees = await prisma.treeMember.findMany({
    where: { userId: session.userId },
    select: { treeId: true },
  });
  const memberTreeIds = memberTrees.map((m) => m.treeId);
  const publicTrees = await prisma.tree.findMany({
    where: { visibility: "PUBLIC" },
    select: { id: true },
  });
  const publicTreeIds = publicTrees.map((t) => t.id);
  const allowedTreeIds = [...new Set([...memberTreeIds, ...publicTreeIds])];
  if (treeId && !allowedTreeIds.includes(treeId)) {
    return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  }
  const scope = treeId ? [treeId] : allowedTreeIds;
  if (scope.length === 0) return NextResponse.json({ results: [] });

  const results: unknown[] = [];
  // Filtrer en base d'abord (tokens OR) pour scorer tous les résultats
  // candidats — sinon le `take` limite la collecte avant la notation.
  const tokens = tokenize(query);
  const tokenFilter = tokens.map((token) => ({
    name: { path: "normalized", string_contains: token },
  }));

  if (type === "person" || type === "all") {
    const persons = await prisma.person.findMany({
      where: {
        status: "ACTIVE",
        memberships: { some: { treeId: { in: scope } } },
        ...(tokenFilter.length > 0 ? { OR: tokenFilter } : {}),
      },
      include: {
        memberships: { select: { treeId: true } },
        assertions: { where: { predicate: "OCCUPATION" }, take: 1, select: { value: true } },
      },
      take: 500,
    });

    for (const person of persons) {
      const name = parseName(person.name);
      const score = matchScore(query, name.displayForm);
      if (score > 0) {
        const occupation = person.assertions[0]?.value;
        results.push({
          type: "person",
          id: person.id,
          slug: person.slug,
          name: name.displayForm,
          score,
          treeIds: person.memberships.map((m) => m.treeId),
          occupation,
        });
      }
    }
  }

  if (type === "source" || type === "all") {
    const sources = await prisma.source.findMany({
      where: {
        treeId: { in: scope },
        ...(tokens.length > 0
          ? { OR: tokens.map((token) => ({ title: { contains: token } })) }
          : {}),
      },
      take: 500,
    });
    for (const source of sources) {
      const score = matchScore(query, source.title);
      if (score > 0) {
        results.push({ type: "source", id: source.id, title: source.title, score });
      }
    }
  }

  if (type === "event" || type === "all") {
    const events = await prisma.event.findMany({
      where: {
        treeId: { in: scope },
        ...(tokens.length > 0
          ? {
              OR: [
                ...tokens.map((token) => ({ type: { contains: token } })),
                ...tokens.map((token) => ({ description: { contains: token } })),
              ],
            }
          : {}),
      },
      include: { participations: { include: { person: true } } },
      take: 500,
    });
    for (const event of events) {
      const date = isDateRange(event.date) ? JSON.stringify(event.date) : "";
      const participant = event.participations[0]?.person
        ? parseName(event.participations[0].person.name).displayForm
        : "";
      const score = matchScore(query, `${participant} ${event.type} ${date}`);
      if (score > 0) {
        results.push({ type: "event", id: event.id, participant, date, score });
      }
    }
  }

  results.sort((a, b) => (b as { score: number }).score - (a as { score: number }).score);
  return NextResponse.json({ results });
}