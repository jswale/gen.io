import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { hashToken, generateToken } from "@/lib/security/password";

export const SESSION_COOKIE = "genio_session";
const SESSION_TTL_REMEMBER_DAYS = 30;
const SESSION_TTL_SHORT_MS = 24 * 3600 * 1000; // 24h sans « se souvenir de moi »

export type SessionOptions = {
  /** true = session longue (30 j), false = session de courte durée (24 h). */
  remember?: boolean;
};

function rememberTtlMs(options: SessionOptions): number {
  return options.remember === false
    ? SESSION_TTL_SHORT_MS
    : SESSION_TTL_REMEMBER_DAYS * 24 * 3600 * 1000;
}

export async function createSession(
  userId: string,
  options: SessionOptions = {},
): Promise<string> {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + rememberTtlMs(options));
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

export function sessionCookie(token: string, options: SessionOptions = {}): string {
  const maxAge = Math.floor(rememberTtlMs(options) / 1000);
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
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