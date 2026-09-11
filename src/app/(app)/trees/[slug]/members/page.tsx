import { forbidden } from "next/navigation";
import { getServerMessages } from "@/i18n/server";
import { prisma } from "@/lib/db/prisma";
import { AddMemberForm } from "@/features/members/AddMemberForm";
import { loadTreeDetailContext } from "@/lib/domain/trees/tree-detail-context";

export const dynamic = "force-dynamic";

export default async function TreeMembersPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getServerMessages();
  const { tree, canManageMembers } = await loadTreeDetailContext(slug);
  if (!canManageMembers) forbidden();

  const members = await prisma.treeMember.findMany({
    where: { treeId: tree.id },
    include: { user: true },
    orderBy: { createdAt: "asc" },
  });

  return (
    <>
      <h2 className="section-title">{t.members.title}</h2>
      <AddMemberForm treeId={tree.id} />
      <ul className="list-clean">
        {members.map((m) => (
          <li key={m.userId}>
            <div className="list-item card">
              <div className="source-list-main">
                <span className="list-item-name">{m.user.displayName ?? m.user.email}</span>
                <span className="list-item-meta">{m.role}</span>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
