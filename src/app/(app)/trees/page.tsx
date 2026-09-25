import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/prisma";
import { getServerMessages } from "@/i18n/server";
import { TreeList } from "@/features/trees/TreeList";
import { TreeCreatePanel } from "@/features/trees/TreeCreatePanel";
import { RELATION_ROLES, RELATION_TYPES } from "@/lib/domain/relations/relation";
import { computeGenerationCount, type ParentChildEdge } from "@/lib/domain/genealogy/generations";
import { currentUserFromToken, SESSION_COOKIE } from "@/lib/security/auth";

export const dynamic = "force-dynamic";

export default async function TreesPage() {
  const t = await getServerMessages();
  const store = await cookies();
  // Le layout `(app)` garantit déjà une session valide (sinon redirection
  // vers /login) — on la relit ici pour ne lister que les arbres dont
  // l'utilisateur courant est membre, pas tous les arbres de l'instance.
  const user = await currentUserFromToken(store.get(SESSION_COOKIE)?.value);
  if (!user) redirect("/login");
  const trees = await prisma.tree.findMany({
    where: { treeMembers: { some: { userId: user.id } } },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, slug: true, updatedAt: true },
  });
  const treeIds = trees.map((tree) => tree.id);
  const [memberCounts, collaboratorRows, parentChildRelations] = await Promise.all([
    prisma.membership.groupBy({
      by: ["treeId"],
      where: { treeId: { in: treeIds } },
      _count: { treeId: true },
    }),
    prisma.treeMember.findMany({
      where: { treeId: { in: treeIds } },
      orderBy: { createdAt: "asc" },
      select: {
        treeId: true,
        user: { select: { id: true, displayName: true, email: true } },
      },
    }),
    prisma.relation.findMany({
      where: { treeId: { in: treeIds }, type: RELATION_TYPES.PARENT_CHILD },
      select: {
        treeId: true,
        participations: { select: { personId: true, role: true } },
      },
    }),
  ]);
  const personCountByTreeId = new Map(
    memberCounts.map((row) => [row.treeId, row._count.treeId]),
  );
  const collaboratorsByTreeId = new Map<
    string,
    { id: string; displayName: string | null; email: string }[]
  >();
  for (const row of collaboratorRows) {
    const list = collaboratorsByTreeId.get(row.treeId) ?? [];
    list.push(row.user);
    collaboratorsByTreeId.set(row.treeId, list);
  }
  const edgesByTreeId = new Map<string, ParentChildEdge[]>();
  for (const relation of parentChildRelations) {
    const parentIds = relation.participations
      .filter((p) => p.role === RELATION_ROLES.PARENT)
      .map((p) => p.personId);
    const childIds = relation.participations
      .filter((p) => p.role === RELATION_ROLES.CHILD)
      .map((p) => p.personId);
    if (parentIds.length === 0 || childIds.length === 0) continue;
    const edges = edgesByTreeId.get(relation.treeId) ?? [];
    for (const parentId of parentIds) {
      for (const childId of childIds) edges.push({ parentId, childId });
    }
    edgesByTreeId.set(relation.treeId, edges);
  }
  const treesWithCounts = trees.map((tree) => {
    const personCount = personCountByTreeId.get(tree.id) ?? 0;
    const edges = edgesByTreeId.get(tree.id) ?? [];
    const generations = edges.length > 0 ? computeGenerationCount(edges) : personCount > 0 ? 1 : 0;
    return {
      ...tree,
      personCount,
      generations,
      updatedAt: tree.updatedAt.toISOString(),
      collaborators: collaboratorsByTreeId.get(tree.id) ?? [],
    };
  });

  return (
    <section>
      <header className="page-header page-header-with-actions">
        <div>
          <h1 className="page-title">{t.trees.title}</h1>
          <p className="page-subtitle">{t.trees.subtitle}</p>
        </div>
        <TreeCreatePanel />
      </header>
      <TreeList trees={treesWithCounts} />
    </section>
  );
}