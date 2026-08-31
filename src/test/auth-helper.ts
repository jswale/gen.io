import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { createSession } from "@/lib/security/auth";
import { hashPassword } from "@/lib/security/password";
import type { TreeRole } from "@/lib/domain/permissions/permissions";

/**
 * Crée un utilisateur + une session de test et retourne le token de session.
 * Utilisé par les tests d'intégration pour authentifier les requêtes.
 */
export async function createTestUser(email?: string) {
  const unique = Date.now() + Math.random().toString(36).slice(2, 8);
  const user = await prisma.user.create({
    data: {
      email: email ?? `test-${unique}@example.com`,
      passwordHash: hashPassword("password-123"),
      displayName: "Testeur",
    },
  });
  const token = await createSession(user.id);
  return { user, token };
}

/** Crée un arbre et en fait un membre de l'utilisateur avec le rôle donné. */
export async function createTestTree(userId: string, role: TreeRole = "OWNER") {
  const unique = Date.now() + Math.random().toString(36).slice(2, 8);
  const tree = await prisma.tree.create({
    data: {
      name: `Arbre test ${unique}`,
      slug: `arbre-test-${unique}`,
      treeMembers: { create: [{ userId, role }] },
    },
  });
  return tree;
}

/** Ajoute un cookie de session à une requête Next. */
export function withAuth(request: NextRequest, token: string): NextRequest {
  request.cookies.set("genio_session", token);
  return request;
}

export function authedRequest(
  url: string,
  token: string,
  body?: unknown,
  method: "POST" | "PATCH" | "PUT" = "POST",
): NextRequest {
  const request = new NextRequest(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      Cookie: `genio_session=${token}`,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return request;
}

export function authedGet(url: string, token: string): NextRequest {
  return new NextRequest(url, {
    headers: { Cookie: `genio_session=${token}` },
  });
}