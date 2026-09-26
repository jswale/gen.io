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
  // Les noms (JSON) et les titres ne se filtrent pas de façon fiable en base
  // sans tenir compte des accents ni de la casse (SQLite comme Postgres) :
  // on charge les champs utiles de tout le périmètre, puis on note chaque
  // candidat avec `matchScore`, qui normalise les deux côtés.
  const tokens = tokenize(query);
  if (tokens.length === 0) return NextResponse.json({ results: [] });

  if (type === "person" || type === "all") {
    const persons = await prisma.person.findMany({
      where: {
        status: "ACTIVE",
        memberships: { some: { treeId: { in: scope } } },
      },
      select: {
        id: true,
        slug: true,
        name: true,
        memberships: { select: { treeId: true } },
      },
    });

    const matches = persons
      .map((person) => ({
        person,
        displayForm: parseName(person.name).displayForm,
      }))
      .map((entry) => ({ ...entry, score: matchScore(query, entry.displayForm) }))
      .filter((entry) => entry.score > 0);

    // Le métier n'est chargé que pour les personnes retenues.
    const occupations = await prisma.assertion.findMany({
      where: {
        predicate: "OCCUPATION",
        subjectId: { in: matches.map((m) => m.person.id) },
      },
      select: { subjectId: true, value: true },
    });
    const occupationByPerson = new Map<string, unknown>();
    for (const assertion of occupations) {
      if (!occupationByPerson.has(assertion.subjectId)) {
        occupationByPerson.set(assertion.subjectId, assertion.value);
      }
    }

    // Années de naissance/décès, pour départager les homonymes dans les listes.
    const lifeEvents = await prisma.eventParticipation.findMany({
      where: {
        personId: { in: matches.map((m) => m.person.id) },
        event: { type: { in: ["BIRTH", "DEATH"] } },
      },
      select: { personId: true, event: { select: { type: true, date: true } } },
    });
    const yearOf = (personId: string, type: string): number | undefined => {
      for (const participation of lifeEvents) {
        if (participation.personId !== personId || participation.event.type !== type) continue;
        if (!isDateRange(participation.event.date)) continue;
        const year = (participation.event.date.start ?? participation.event.date.end)?.year;
        if (year) return year;
      }
      return undefined;
    };

    for (const { person, displayForm, score } of matches) {
      results.push({
        type: "person",
        birthYear: yearOf(person.id, "BIRTH"),
        deathYear: yearOf(person.id, "DEATH"),
        id: person.id,
        slug: person.slug,
        name: displayForm,
        score,
        treeIds: person.memberships.map((m) => m.treeId),
        occupation: occupationByPerson.get(person.id),
      });
    }
  }

  if (type === "source" || type === "all") {
    const sources = await prisma.source.findMany({
      where: { treeId: { in: scope } },
      select: { id: true, title: true },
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
      select: {
        id: true,
        type: true,
        title: true,
        description: true,
        date: true,
        participations: { select: { person: { select: { name: true } } }, take: 1 },
      },
    });
    for (const event of events) {
      const date = isDateRange(event.date) ? JSON.stringify(event.date) : "";
      const participant = event.participations[0]?.person
        ? parseName(event.participations[0].person.name).displayForm
        : "";
      const score = matchScore(
        query,
        [participant, event.type, event.title, event.description, date].filter(Boolean).join(" "),
      );
      if (score > 0) {
        results.push({ type: "event", id: event.id, participant, date, score });
      }
    }
  }

  results.sort((a, b) => (b as { score: number }).score - (a as { score: number }).score);
  return NextResponse.json({ results });
}