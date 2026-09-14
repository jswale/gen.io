import { getServerMessages } from "@/i18n/server";
import { TreeDetailHeader } from "@/features/trees/TreeDetailHeader";
import { TreeTabs } from "@/features/trees/TreeTabs";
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
  const t = await getServerMessages();
  const { tree, canManageMembers, canDeleteTree } = await loadTreeDetailContext(slug);
  const { personCount, generations } = await loadTreeHeaderStats(tree.id);

  const base = `/trees/${slug}`;
  const tabs = [
    { href: base, label: t.trees.overviewTitle },
    { href: `${base}/tree`, label: t.trees.genealogyTitle },
    { href: `${base}/people`, label: t.trees.personsTitle },
    { href: `${base}/timeline`, label: t.events.timelineTitle },
    { href: `${base}/media`, label: t.trees.mediaTitle },
    { href: `${base}/places`, label: t.trees.placesTitle },
    { href: `${base}/activity`, label: t.trees.activityTitle },
    { href: `${base}/sources`, label: t.sources.treeSourcesTitle },
  ];

  return (
    <section className="tree-detail-section">
      <TreeDetailHeader
        tree={tree}
        base={base}
        personCount={personCount}
        generations={generations}
        canManageMembers={canManageMembers}
        canDeleteTree={canDeleteTree}
      />

      <TreeTabs tabs={tabs} ariaLabel={t.trees.title} />

      <div className="tree-detail-content">{children}</div>
    </section>
  );
}
