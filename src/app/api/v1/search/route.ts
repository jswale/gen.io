import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { hashToken } from "@/lib/security/password";
import { SESSION_COOKIE } from "@/lib/security/auth";
import { parseName } from "@/lib/domain/names/persist";
import { matchScore } from "@/lib/domain/search/search";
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

  // L'utilisateur ne cherche que dans les arbres dont il est membre.
  const memberTrees = await prisma.treeMember.findMany({
    where: { userId: session.userId },
    select: { treeId: true },
  });
  const allowedTreeIds = memberTrees.map((m) => m.treeId);
  if (treeId && !allowedTreeIds.includes(treeId)) {
    return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  }
  const scope = treeId ? [treeId] : allowedTreeIds;
  if (scope.length === 0) return NextResponse.json({ results: [] });

  const results: unknown[] = [];

  if (type === "person" || type === "all") {
    const persons = await prisma.person.findMany({
      where: {
        status: "ACTIVE",
        memberships: { some: { treeId: { in: scope } } },
      },
      include: {
        memberships: { select: { treeId: true } },
        assertions: { where: { predicate: "OCCUPATION" }, take: 1, select: { value: true } },
      },
      take: 50,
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
      where: { treeId: { in: scope } },
      take: 50,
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
      where: { treeId: { in: scope } },
      include: { participations: { include: { person: true } } },
      take: 50,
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