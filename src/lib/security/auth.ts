import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { hashToken, generateToken } from "@/lib/security/password";

export const SESSION_COOKIE = "genio_session";
const SESSION_TTL_DAYS = 30;

export async function createSession(userId: string): Promise<string> {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 3600 * 1000);
  await prisma.session.create({
    data: { userId, tokenHash: hashToken(token), expiresAt },
  });
  return token;
}

export async function destroySession(token: string) {
  await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

export async function currentUserFromToken(token: string | undefined) {
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session || session.expiresAt < new Date()) return null;
  if (session.user.status !== "ACTIVE") return null;

  return { id: session.user.id, email: session.user.email, displayName: session.user.displayName };
}

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_DAYS * 24 * 3600}`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

/** Réponse 401 uniforme. */
export function unauthorizedResponse(): NextResponse {
  return NextResponse.json(
    { error: "Authentification requise." },
    { status: 401 },
  );
}

export function forbiddenResponse(): NextResponse {
  return NextResponse.json(
    { error: "Accès refusé." },
    { status: 403 },
  );
}