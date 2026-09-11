import { getServerMessages } from "@/i18n/server";
import { prisma } from "@/lib/db/prisma";
import { MediaGallery } from "@/features/media/MediaGallery";
import { loadTreeDetailContext } from "@/lib/domain/trees/tree-detail-context";

export const dynamic = "force-dynamic";

export default async function TreeMediaPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getServerMessages();
  const { tree } = await loadTreeDetailContext(slug);

  const media = await prisma.media.findMany({
    where: { treeId: tree.id },
    orderBy: { createdAt: "desc" },
  });

  return (
    <>
      <h2 className="section-title tree-tab-title">{t.trees.mediaTitle}</h2>
      <MediaGallery
        treeId={tree.id}
        items={media.map((m) => ({
          id: m.id,
          filename: m.filename,
          type: m.type,
          mimeType: m.mimeType,
          size: m.size,
          title: m.title ?? undefined,
          sensitivity: m.sensitivity,
        }))}
        showFilters
        showUpload={false}
      />
    </>
  );
}
