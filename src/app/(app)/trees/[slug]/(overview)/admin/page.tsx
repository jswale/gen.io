import { forbidden } from "next/navigation";
import { GitMerge } from "lucide-react";
import { getServerMessages } from "@/i18n/server";
import { prisma } from "@/lib/db/prisma";
import { AddMemberForm } from "@/features/members/AddMemberForm";
import { GedcomMergeDialog } from "@/features/import-export/GedcomMergeDialog";
import { Card } from "@/features/ui/Card";
import { DeleteTreeButton } from "@/features/trees/DeleteTreeButton";
import { RenameTreeForm } from "@/features/trees/RenameTreeForm";
import { loadTreeDetailContext } from "@/lib/domain/trees/tree-detail-context";

export const dynamic = "force-dynamic";

export default async function TreeAdminPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getServerMessages();
  const { tree, canManageMembers, canDeleteTree } =
    await loadTreeDetailContext(slug);
  if (!canManageMembers) forbidden();

  const members = await prisma.treeMember.findMany({
    where: { treeId: tree.id },
    include: { user: true },
    orderBy: { createdAt: "asc" },
  });

  return (
    <>
      <h2 className="section-title">{t.trees.adminTitle}</h2>
      <div className="admin-stack">
        <RenameTreeForm treeId={tree.id} initialName={tree.name} initialSlug={tree.slug} />
        <AddMemberForm
          treeId={tree.id}
          members={members.map((m) => ({
            userId: m.userId,
            name: m.user.displayName ?? m.user.email,
            role: m.role,
          }))}
        />

        <Card className="gedcom-merge-nav-card">
          <div className="gedcom-merge-icon-box">
            <GitMerge size={20} aria-hidden="true" />
          </div>
          <div className="gedcom-merge-nav-card-body">
            <h3 className="card-title">{t.gedcomMerge.navEntry}</h3>
            <p className="list-item-meta">{t.gedcomMerge.navEntryHint}</p>
          </div>
          <GedcomMergeDialog treeId={tree.id} treeSlug={slug} treeName={tree.name} />
        </Card>

        {canDeleteTree && (
          <Card
            className="delete-card gedcom-merge-nav-card"
            data-testid="tree-delete-zone"
          >
            <div className="gedcom-merge-nav-card-body">
              <h3 className="card-title">{t.trees.deleteZoneTitle}</h3>
              <p className="list-item-meta">{t.trees.deleteZoneHint}</p>
            </div>
            <DeleteTreeButton treeId={tree.id} treeName={tree.name} />
          </Card>
        )}
      </div>
    </>
  );
}
