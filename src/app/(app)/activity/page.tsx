import { prisma } from "@/lib/db/prisma";
import { getServerMessages } from "@/i18n/server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { hashToken } from "@/lib/security/password";
import { SESSION_COOKIE } from "@/lib/security/auth";
import { Card } from "@/features/ui/Card";
import { NotificationsList } from "@/features/collaboration/NotificationsList";

export const dynamic = "force-dynamic";

export default async function ActivitePage() {
  const t = await getServerMessages();
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  const session = token
    ? await prisma.session.findUnique({
        where: { tokenHash: hashToken(token) },
        include: { user: true },
      })
    : null;
  if (!session || session.expiresAt < new Date()) redirect("/login");

  const trees = await prisma.treeMember.findMany({
    where: { userId: session.userId },
    select: { treeId: true },
  });
  const treeIds = trees.map((t) => t.treeId);

  const activities = treeIds.length
    ? await prisma.activity.findMany({
        where: { treeId: { in: treeIds } },
        include: {
          actor: { select: { id: true, email: true, displayName: true } },
          tree: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      })
    : [];

  return (
    <section>
      <header className="page-header">
        <h1 className="page-title">{t.collaboration.activityTitle}</h1>
      </header>

      <NotificationsList />

      <h2 className="section-title">{t.collaboration.activityTitle}</h2>
      {activities.length === 0 ? (
        <div className="empty-state">
          <p>{t.collaboration.activityEmpty}</p>
        </div>
      ) : (
        <ul className="list-clean" data-testid="activity-list">
          {activities.map((a) => (
            <li key={a.id}>
              <Card padded={false} className="list-item">
                <span className="list-item-name">{a.type}</span>
                <span className="list-item-meta">
                  {a.tree.name} ·{" "}
                  {t.collaboration.actorOn.replace(
                    "{actor}",
                    a.actor.displayName ?? a.actor.email,
                  )}
                </span>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}