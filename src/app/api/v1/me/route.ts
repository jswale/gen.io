import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { hashToken } from "@/lib/security/password";
import { SESSION_COOKIE } from "@/lib/security/auth";

export async function PATCH(request: NextRequest) {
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

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Corps invalide." }, { status: 400 });
  }

  const data: Record<string, string> = {};

  if (typeof body.displayName === "string") {
    const trimmed = body.displayName.trim();
    if (!trimmed) {
      return NextResponse.json({ error: "displayName invalide." }, { status: 400 });
    }
    data.displayName = trimmed;
  }

  if (body.language !== undefined) {
    if (body.language !== "fr" && body.language !== "en") {
      return NextResponse.json({ error: "language invalide." }, { status: 400 });
    }
    data.language = body.language;
  }

  if (body.avatarUrl !== undefined) {
    if (body.avatarUrl !== null && typeof body.avatarUrl !== "string") {
      return NextResponse.json({ error: "avatarUrl invalide." }, { status: 400 });
    }
    data.avatarUrl = body.avatarUrl;
  }

  if (body.displayName === undefined && body.language === undefined && body.avatarUrl === undefined) {
    return NextResponse.json({ error: "Aucun champ à mettre à jour." }, { status: 400 });
  }

  const updated = await prisma.user.update({
    where: { id: session.userId },
    data: { ...data, updatedAt: new Date() },
  });

  return NextResponse.json({ ok: true, language: updated.language, avatarUrl: updated.avatarUrl });
}