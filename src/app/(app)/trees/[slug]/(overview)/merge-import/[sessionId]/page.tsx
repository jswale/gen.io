import { forbidden, notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db/prisma";
import { getServerMessages } from "@/i18n/server";
import { Card } from "@/features/ui/Card";
import { GedcomMergeReview } from "@/features/import-export/GedcomMergeReview";
import { loadTreeDetailContext } from "@/lib/domain/trees/tree-detail-context";
import type { GedcomMergeDiff } from "@/lib/domain/import-export/gedcom-merge";

export const dynamic = "force-dynamic";

export default async function TreeMergeImportReviewPage({
  params,
}: {
  params: Promise<{ slug: string; sessionId: string }>;
}) {
  const { slug, sessionId } = await params;
  const { tree, canManageMembers } = await loadTreeDetailContext(slug);
  if (!canManageMembers) forbidden();

  const session = await prisma.gedcomImportSession.findUnique({ where: { id: sessionId } });
  if (!session || session.treeId !== tree.id) notFound();

  if (session.status !== "PENDING") {
    const t = await getServerMessages();
    return (
      <Card>
        <p className="list-item-meta">{t.gedcomMerge.noSessionData}</p>
        <Link href={`/trees/${slug}/admin`} className="btn btn-outline">
          {t.gedcomMerge.backToAdmin}
        </Link>
      </Card>
    );
  }

  return (
    <GedcomMergeReview
      sessionId={session.id}
      treeSlug={slug}
      diff={session.diff as unknown as GedcomMergeDiff}
    />
  );
}
