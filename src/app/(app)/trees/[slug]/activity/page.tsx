import { getServerMessages } from "@/i18n/server";
import { prisma } from "@/lib/db/prisma";
import { EmptyState } from "@/features/ui/EmptyState";
import { loadTreeDetailContext } from "@/lib/domain/trees/tree-detail-context";

export const dynamic = "force-dynamic";

function initialsOf(user: { displayName: string | null; email: string }): string {
  if (user.displayName) {
    return user.displayName
      .split(" ")
      .map((word) => word[0] ?? "")
      .join("")
      .toUpperCase()
      .slice(0, 2);
  }
  return user.email.slice(0, 2).toUpperCase();
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export default async function TreeActivityPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getServerMessages();
  const { session, tree } = await loadTreeDetailContext(slug);

  const activities = await prisma.activity.findMany({
    where: { treeId: tree.id },
    include: { actor: { select: { displayName: true, email: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const now = new Date();
  const todayKey = dayKey(now);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = dayKey(yesterday);

  function groupLabel(date: Date): string {
    const key = dayKey(date);
    if (key === todayKey) return t.trees.activityToday;
    if (key === yesterdayKey) return t.trees.activityYesterday;
    return date.toLocaleDateString(session.user.language, {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  const groups = new Map<string, typeof activities>();
  for (const activity of activities) {
    const label = groupLabel(activity.createdAt);
    const group = groups.get(label) ?? [];
    group.push(activity);
    groups.set(label, group);
  }

  return (
    <>
      <h2 className="section-title tree-tab-title">{t.trees.activityTitle}</h2>
      {activities.length === 0 ? (
        <EmptyState
          testId="empty-tree-activity"
          title={t.trees.activityEmptyTitle}
          subtitle={t.trees.activityEmptySubtitle}
        />
      ) : (
        <div className="activity-groups" data-testid="tree-activity">
          {[...groups.entries()].map(([label, items]) => (
            <div key={label} className="activity-group">
              <div className="activity-group-label">{label}</div>
              <div className="activity-group-card">
                {items.map((activity) => (
                  <div key={activity.id} className="tree-activity-item activity-group-item">
                    <span className="tree-activity-avatar" aria-hidden="true">
                      {initialsOf(activity.actor)}
                    </span>
                    <div>
                      <div className="tree-activity-text">
                        {activity.type} —{" "}
                        {t.collaboration.actorOn.replace(
                          "{actor}",
                          activity.actor.displayName ?? activity.actor.email,
                        )}
                      </div>
                      <div className="tree-activity-time">
                        {activity.createdAt.toLocaleTimeString(session.user.language, {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
