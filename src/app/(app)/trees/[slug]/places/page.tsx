import { getServerMessages } from "@/i18n/server";
import { prisma } from "@/lib/db/prisma";
import { PlaceList } from "@/features/places/PlaceList";
import { loadTreeDetailContext } from "@/lib/domain/trees/tree-detail-context";

export const dynamic = "force-dynamic";

export default async function TreePlacesPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getServerMessages();
  const { tree } = await loadTreeDetailContext(slug);

  // La page ne fait que regrouper les lieux réellement référencés par un
  // événement : un lieu créé sans jamais être utilisé n'a rien à y montrer
  // et n'apparaît pas.
  const events = await prisma.event.findMany({
    where: { treeId: tree.id, placeId: { not: null } },
    select: { placeId: true, participations: { select: { personId: true } } },
  });

  const statsByPlaceId = new Map<string, { eventCount: number; personIds: Set<string> }>();
  for (const event of events) {
    if (!event.placeId) continue;
    const stat = statsByPlaceId.get(event.placeId) ?? {
      eventCount: 0,
      personIds: new Set<string>(),
    };
    stat.eventCount += 1;
    for (const p of event.participations) stat.personIds.add(p.personId);
    statsByPlaceId.set(event.placeId, stat);
  }

  const places = statsByPlaceId.size
    ? await prisma.place.findMany({
        where: { treeId: tree.id, id: { in: [...statsByPlaceId.keys()] } },
        orderBy: { name: "asc" },
      })
    : [];

  return (
    <>
      <h2 className="section-title tree-tab-title">{t.trees.placesTitle}</h2>
      <PlaceList
        places={places.map((place) => {
          const stat = statsByPlaceId.get(place.id);
          return {
            id: place.id,
            name: place.name,
            type: place.type,
            eventCount: stat?.eventCount ?? 0,
            personCount: stat?.personIds.size ?? 0,
          };
        })}
      />
    </>
  );
}
