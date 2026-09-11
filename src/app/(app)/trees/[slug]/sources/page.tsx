import { getServerMessages } from "@/i18n/server";
import { prisma } from "@/lib/db/prisma";
import { SourceList } from "@/features/sources/SourceList";
import { loadTreeDetailContext } from "@/lib/domain/trees/tree-detail-context";

export const dynamic = "force-dynamic";

export default async function TreeSourcesPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getServerMessages();
  const { tree } = await loadTreeDetailContext(slug);

  const sources = await prisma.source.findMany({
    where: { treeId: tree.id },
    include: { _count: { select: { assertions: true } } },
    orderBy: { title: "asc" },
  });

  return (
    <>
      <h2 className="section-title tree-tab-title">{t.sources.treeSourcesTitle}</h2>
      <SourceList
        sources={sources.map((source) => ({
          id: source.id,
          title: source.title,
          type: source.type,
          reference: source.reference ?? undefined,
          repository: source.repository ?? undefined,
          assertionCount: source._count.assertions,
        }))}
      />
    </>
  );
}
