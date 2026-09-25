import { forbidden } from "next/navigation";
import { GedcomMergeUpload } from "@/features/import-export/GedcomMergeUpload";
import { loadTreeDetailContext } from "@/lib/domain/trees/tree-detail-context";

export const dynamic = "force-dynamic";

export default async function TreeMergeImportPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { tree, canManageMembers } = await loadTreeDetailContext(slug);
  if (!canManageMembers) forbidden();

  return <GedcomMergeUpload treeId={tree.id} treeSlug={slug} treeName={tree.name} />;
}
