import { getServerMessages } from "@/i18n/server";
import { prisma } from "@/lib/db/prisma";
import { parseName } from "@/lib/domain/names/persist";
import { isDateRange } from "@/lib/domain/dates/date";
import { Timeline } from "@/features/events/Timeline";
import { loadTreeDetailContext } from "@/lib/domain/trees/tree-detail-context";

export const dynamic = "force-dynamic";

export default async function TreeTimelinePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getServerMessages();
  const { tree } = await loadTreeDetailContext(slug);

  const events = await prisma.event.findMany({
    where: { treeId: tree.id },
    include: {
      place: true,
      participations: { include: { person: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const timelineEvents = events.map((event) => ({
    id: event.id,
    type: event.type,
    date: isDateRange(event.date) ? event.date : undefined,
    description: event.description ?? undefined,
    place: event.place,
    participants: event.participations.map(
      (p) => parseName(p.person.name).displayForm,
    ),
  }));

  const years = timelineEvents
    .map((event) => event.date?.start?.year ?? event.date?.end?.year)
    .filter((year): year is number => typeof year === "number");
  const earliestYear = years.length > 0 ? Math.min(...years) : null;

  return (
    <>
      <h2 className="section-title tree-tab-title">{t.events.timelineFamilyTitle}</h2>
      {earliestYear !== null && (
        <p className="tree-overview-subtitle">
          {t.events.timelineSubtitle.replace("{year}", String(earliestYear))}
        </p>
      )}
      <Timeline
        events={timelineEvents}
        variant="plain"
        emptyTitle={t.events.timelineEmptyTree}
        emptySubtitle={t.events.timelineEmptyTreeSubtitle}
      />
    </>
  );
}
