import { cache } from "react";
import { forbidden, notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { hashToken } from "@/lib/security/password";
import { SESSION_COOKIE } from "@/lib/security/auth";
import { can, PERMISSIONS, type TreeRole } from "@/lib/domain/permissions/permissions";
import { RELATION_ROLES, RELATION_TYPES } from "@/lib/domain/relations/relation";
import { computeGenerationCount, type ParentChildEdge } from "@/lib/domain/genealogy/generations";

/**
 * Contexte commun à toutes les pages de détail d'un arbre (layout + onglets) :
 * session, arbre, appartenance de l'utilisateur courant. Mémoïsé par requête
 * (`cache`) — le layout et la page active y accèdent chacun sans dupliquer
 * les allers-retours base de données.
 */
export const loadTreeDetailContext = cache(async (slug: string) => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  const session = token
    ? await prisma.session.findUnique({
        where: { tokenHash: hashToken(token) },
        include: { user: true },
      })
    : null;
  if (!session || session.expiresAt < new Date()) redirect("/login");

  const tree = await prisma.tree.findUnique({ where: { slug } });
  if (!tree) notFound();

  const membership = await prisma.treeMember.findUnique({
    where: { treeId_userId: { treeId: tree.id, userId: session.userId } },
    include: { user: true },
  });
  if (!membership) forbidden();

  const role = membership.role as TreeRole;
  return {
    session,
    tree,
    membership,
    role,
    canManageMembers: can(role, PERMISSIONS.MANAGE_MEMBERS),
    canDeleteTree: can(role, PERMISSIONS.DELETE),
  };
});

/** Nombre de personnes et de générations affichés dans l'en-tête — mémoïsé
 * par requête au même titre que le contexte ci-dessus. */
export const loadTreeHeaderStats = cache(async (treeId: string) => {
  const [personCount, parentChildRelations] = await Promise.all([
    prisma.membership.count({ where: { treeId } }),
    prisma.relation.findMany({
      where: { treeId, type: RELATION_TYPES.PARENT_CHILD },
      select: { participations: { select: { personId: true, role: true } } },
    }),
  ]);

  const edges: ParentChildEdge[] = [];
  for (const relation of parentChildRelations) {
    const parentIds = relation.participations
      .filter((p) => p.role === RELATION_ROLES.PARENT)
      .map((p) => p.personId);
    const childIds = relation.participations
      .filter((p) => p.role === RELATION_ROLES.CHILD)
      .map((p) => p.personId);
    for (const parentId of parentIds) {
      for (const childId of childIds) edges.push({ parentId, childId });
    }
  }
  const generations =
    edges.length > 0 ? computeGenerationCount(edges) : personCount > 0 ? 1 : 0;

  return { personCount, generations };
});
