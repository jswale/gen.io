import { prisma } from "@/lib/db/prisma";
import { PaginatedPersonList } from "@/features/persons/PaginatedPersonList";
import { loadTreeDetailContext } from "@/lib/domain/trees/tree-detail-context";

export const dynamic = "force-dynamic";

export default async function TreePeoplePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { tree } = await loadTreeDetailContext(slug);

  const personCount = await prisma.membership.count({ where: { treeId: tree.id } });

  return (
    <PaginatedPersonList treeId={tree.id} refreshKey={personCount} totalCount={personCount} />
  );
}
