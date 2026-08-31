import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { slugify, uniqueSlug } from "@/lib/domain/slugs/slug";
import { recordChange, CHANGE_ACTIONS } from "@/lib/audit/versioning";
import { OBJECT_TYPES } from "@/lib/domain/changes/change";
import { currentUserFromToken, unauthorizedResponse, SESSION_COOKIE } from "@/lib/security/auth";

export async function GET(request: NextRequest) {
  const user = await currentUserFromToken(
    request.cookies.get(SESSION_COOKIE)?.value,
  );
  if (!user) return unauthorizedResponse();

  const showDeleted = request.nextUrl.searchParams.get("deleted") === "1";
  const trees = await prisma.tree.findMany({
    where: {
      status: showDeleted ? "DELETED" : { not: "DELETED" },
      treeMembers: { some: { userId: user.id } },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      slug: true,
      status: true,
      deletedAt: true,
    },
  });
  return NextResponse.json({ trees });
}

export async function POST(request: NextRequest) {
  const user = await currentUserFromToken(
    request.cookies.get(SESSION_COOKIE)?.value,
  );
  if (!user) return unauthorizedResponse();

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";

  if (!name) {
    return NextResponse.json(
      { error: "Le nom de l'arbre est requis." },
      { status: 400 },
    );
  }

  const slug = await uniqueSlug(slugify(name), async (candidate) => {
    const existing = await prisma.tree.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    return existing !== null;
  });

  // Le créateur devient propriétaire (OWNER) de l'arbre.
  const tree = await prisma.tree.create({
    data: {
      name,
      slug,
      treeMembers: { create: [{ userId: user.id, role: "OWNER" }] },
    },
  });

  await recordChange({
    treeId: tree.id,
    objectType: OBJECT_TYPES.TREE,
    objectId: tree.id,
    action: CHANGE_ACTIONS.CREATE,
    actor: user.id,
    newValue: { name, slug },
  });

  return NextResponse.json({ tree }, { status: 201 });
}