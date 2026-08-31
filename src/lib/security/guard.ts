import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { hashToken } from "@/lib/security/password";
import { can, type Permission, type TreeRole } from "@/lib/domain/permissions/permissions";
import { forbiddenResponse, unauthorizedResponse, SESSION_COOKIE } from "@/lib/security/auth";

export type Authed = {
  userId: string;
  role: TreeRole;
};

/**
 * Vérifie que l'utilisateur connecté est membre de l'arbre avec la
 * permission demandée. Retourne { userId, role } en cas de succès, sinon
 * la réponse d'erreur à renvoyer.
 */
export async function requirePermission(
  request: NextRequest,
  treeId: string,
  permission: Permission,
): Promise<Authed | NextResponse> {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return unauthorizedResponse();

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session || session.expiresAt < new Date()) return unauthorizedResponse();
  if (session.user.status !== "ACTIVE") return unauthorizedResponse();

  const membership = await prisma.treeMember.findUnique({
    where: { treeId_userId: { treeId, userId: session.userId } },
  });
  if (!membership) return forbiddenResponse();

  const role = membership.role as TreeRole;
  if (!can(role, permission)) return forbiddenResponse();

  return { userId: session.userId, role };
}