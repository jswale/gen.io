import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { parseStoryInput } from "@/lib/domain/stories/story";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";

export async function GET(request: NextRequest) {
  const treeId = request.nextUrl.searchParams.get("treeId");
  const eventId = request.nextUrl.searchParams.get("eventId");
  if (!treeId) {
    return NextResponse.json(
      { error: "Le filtre treeId est requis." },
      { status: 400 },
    );
  }
  const auth = await requirePermission(request, treeId, PERMISSIONS.VIEW);
  if (auth instanceof NextResponse) return auth;

  const stories = await prisma.story.findMany({
    where: {
      treeId,
      ...(eventId ? { eventId } : {}),
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ stories });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const input = parseStoryInput(body);

  if (!input) {
    return NextResponse.json(
      { error: "Histoire invalide (arbre, événement et récit requis)." },
      { status: 400 },
    );
  }

  const auth = await requirePermission(request, input.treeId, PERMISSIONS.EDIT);
  if (auth instanceof NextResponse) return auth;

  const event = await prisma.event.findUnique({ where: { id: input.eventId } });
  if (!event || event.treeId !== input.treeId) {
    return NextResponse.json(
      { error: "Événement introuvable dans cet arbre." },
      { status: 400 },
    );
  }

  const story = await prisma.story.create({
    data: {
      treeId: input.treeId,
      eventId: input.eventId,
      body: input.body,
      title: input.title ?? undefined,
    },
  });

  return NextResponse.json({ story }, { status: 201 });
}
