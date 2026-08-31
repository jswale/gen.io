import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { slugify, uniqueSlug } from "@/lib/domain/slugs/slug";

export async function GET() {
  const trees = await prisma.tree.findMany({
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, slug: true },
  });
  return NextResponse.json({ trees });
}

export async function POST(request: NextRequest) {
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

  const tree = await prisma.tree.create({ data: { name, slug } });
  return NextResponse.json({ tree }, { status: 201 });
}