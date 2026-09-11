import { getServerMessages } from "@/i18n/server";
import { prisma } from "@/lib/db/prisma";
import { ImportExportPanel } from "@/features/import-export/ImportExportPanel";
import { loadTreeDetailContext } from "@/lib/domain/trees/tree-detail-context";

export const dynamic = "force-dynamic";

export default async function TreeImportExportPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getServerMessages();
  const { tree } = await loadTreeDetailContext(slug);

  const recentImport = await prisma.import.findFirst({
    where: { treeId: tree.id, status: "CONFIRMED" },
    orderBy: { createdAt: "desc" },
  });

  return (
    <>
      <h2 className="section-title">{t.importExport.title}</h2>
      <ImportExportPanel treeId={tree.id} recentImportId={recentImport?.id ?? null} />
    </>
  );
}
