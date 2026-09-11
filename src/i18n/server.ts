import { cookies } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { hashToken } from "@/lib/security/password";
import { SESSION_COOKIE } from "@/lib/security/auth";
import { getMessages, type Locale, type Messages } from "./messages";

/**
 * Helpers serveur : détermine la locale d'un utilisateur authentifié depuis
 * sa langue stockée en base, pour la rendre disponible dans les pages.
 */

export async function getLocaleFromSession(): Promise<Locale> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return "fr";
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { user: { select: { language: true } } },
  });
  return session?.user.language === "en" ? "en" : "fr";
}

export async function getServerMessages(): Promise<Messages> {
  return getMessages(await getLocaleFromSession());
}