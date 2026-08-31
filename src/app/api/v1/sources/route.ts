import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { slugify, uniqueSlug } from "@/lib/domain/slugs/slug";
import { parseSourceInput } from "@/lib/domain/sources/persist";

export async function GET(request: NextRequest) {
  const treeId = request.nextUrl.searchParams.get("treeId");

  const sources = await prisma.source.findMany({
    where: treeId ? { treeId } : undefined,
    include: { _count: { select: { assertions: true } } },
    orderBy: { title: "asc" },
  });

  return NextResponse.json({ sources });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const input = parseSourceInput(body);

  if (!input) {
    return NextResponse.json(
      { error: "Source invalide (arbre, titre et type requis)." },
      { status: 400 },
    );
  }

  const tree = await prisma.tree.findUnique({ where: { id: input.treeId } });
  if (!tree) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }

  const slug = await uniqueSlug(slugify(input.title), async (candidate) => {
    const existing = await prisma.source.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    return existing !== null;
  });

  const source = await prisma.source.create({
    data: {
      treeId: input.treeId,
      title: input.title,
      slug,
      type: input.type,
      reference: input.reference ?? undefined,
      repository: input.repository ?? undefined,
    },
  });

  return NextResponse.json({ source }, { status: 201 });
}