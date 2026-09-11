import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { hashPassword, verifyPassword } from "@/lib/security/password";
import {
  clearSessionCookie,
  createSession,
  currentUserFromToken,
  destroySession,
  sessionCookie,
  SESSION_COOKIE,
} from "@/lib/security/auth";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function invalidCredentials(): NextResponse {
  return NextResponse.json(
    { error: "Identifiants invalides." },
    { status: 401 },
  );
}

function rememberOption(body: unknown): { remember?: boolean } {
  return { remember: typeof body?.remember === "boolean" ? body.remember : true };
}

export async function GET(request: NextRequest) {
  const user = await currentUserFromToken(
    request.cookies.get(SESSION_COOKIE)?.value,
  );
  if (!user) return NextResponse.json({ user: null });
  return NextResponse.json({ user });
}

// Inscription : crée le compte et une session.
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";

  if (!EMAIL_RE.test(email)) {
    return NextResponse.json(
      { error: "Adresse e-mail invalide." },
      { status: 400 },
    );
  }
  if (password.length < 8) {
    return NextResponse.json(
      { error: "Le mot de passe doit contenir au moins 8 caractères." },
      { status: 400 },
    );
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json(
      { error: "Un compte existe déjà avec cette adresse." },
      { status: 409 },
    );
  }

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash: hashPassword(password),
      displayName:
        typeof body?.displayName === "string" && body.displayName.trim()
          ? body.displayName.trim()
          : null,
    },
  });

  const token = await createSession(user.id, rememberOption(body));
  return NextResponse.json(
    { user: { id: user.id, email: user.email, displayName: user.displayName } },
    { status: 201, headers: { "Set-Cookie": sessionCookie(token, rememberOption(body)) } },
  );
}

// Connexion.
export async function PATCH(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.status !== "ACTIVE" || !verifyPassword(password, user.passwordHash)) {
    return invalidCredentials();
  }

  const token = await createSession(user.id, rememberOption(body));
  return NextResponse.json(
    { user: { id: user.id, email: user.email, displayName: user.displayName } },
    { headers: { "Set-Cookie": sessionCookie(token, rememberOption(body)) } },
  );
}

// Déconnexion.
export async function DELETE(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token) await destroySession(token);
  return NextResponse.json(
    { ok: true },
    { headers: { "Set-Cookie": clearSessionCookie() } },
  );
}