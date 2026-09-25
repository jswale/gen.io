import { GenealogyPageNav } from "@/features/genealogy-v3/GenealogyPageNav";
import { loadTreeDetailContext, loadTreeHeaderStats } from "@/lib/domain/trees/tree-detail-context";

export const dynamic = "force-dynamic";

export default async function TreeDetailLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { tree, canManageMembers } = await loadTreeDetailContext(slug);
  const { personCount, generations } = await loadTreeHeaderStats(tree.id);

  return (
    <section className="tree-detail-section">
      <GenealogyPageNav
        treeId={tree.id}
        treeSlug={slug}
        treeName={tree.name}
        personCount={personCount}
        generations={generations}
        canManageMembers={canManageMembers}
      />

      <div className="tree-detail-content">{children}</div>
    </section>
  );
}
