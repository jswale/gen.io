import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db/prisma";
import { hashToken } from "@/lib/security/password";
import { SESSION_COOKIE } from "@/lib/security/auth";

const UPLOADS_DIR = path.join(process.cwd(), "public", "uploads");
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_BYTES = 5 * 1024 * 1024;

function hasSession(request: NextRequest) {
  return request.cookies.get(SESSION_COOKIE)?.value;
}

export async function DELETE(request: NextRequest) {
  const token = hasSession(request);
  if (!token) {
    return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  }
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
  });
  if (!session || session.expiresAt < new Date()) {
    return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  }

  const current = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { avatarUrl: true },
  });

  if (current?.avatarUrl?.startsWith("/uploads/")) {
    const oldName = path.basename(current.avatarUrl);
    await unlink(path.join(UPLOADS_DIR, oldName)).catch(() => {});
  }

  await prisma.user.update({
    where: { id: session.userId },
    data: { avatarUrl: null, updatedAt: new Date() },
  });

  return NextResponse.json({ ok: true, avatarUrl: null });
}

export async function POST(request: NextRequest) {
  const token = hasSession(request);
  if (!token) {
    return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  }
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
  });
  if (!session || session.expiresAt < new Date()) {
    return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  }

  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: "Corps invalide." }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Fichier requis." }, { status: 400 });
  }

  if (!ALLOWED.has(file.type)) {
    return NextResponse.json(
      { error: "Format de fichier non pris en charge." },
      { status: 400 },
    );
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "Fichier trop volumineux (5 Mo max)." },
      { status: 413 },
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = path.extname(file.name).toLowerCase() || ".jpg";
  const name = `avatar-${session.userId}-${Date.now()}${ext}`;
  await mkdir(UPLOADS_DIR, { recursive: true });
  await writeFile(path.join(UPLOADS_DIR, name), bytes);

  const current = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { avatarUrl: true },
  });

  if (current?.avatarUrl?.startsWith("/uploads/")) {
    const oldName = path.basename(current.avatarUrl);
    await unlink(path.join(UPLOADS_DIR, oldName)).catch(() => {});
  }

  const avatarUrl = `/uploads/${name}`;
  await prisma.user.update({
    where: { id: session.userId },
    data: { avatarUrl, updatedAt: new Date() },
  });

  return NextResponse.json({ ok: true, avatarUrl });
}