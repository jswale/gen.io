import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";

export async function GET() {
  const trees = await prisma.tree.findMany({
    orderBy: { createdAt: "desc" },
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

  const tree = await prisma.tree.create({ data: { name } });
  return NextResponse.json({ tree }, { status: 201 });
}