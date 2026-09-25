import { MapPinMinusInside } from "lucide-react";
import { getServerMessages } from "@/i18n/server";
import { prisma } from "@/lib/db/prisma";
import { PlaceList } from "@/features/places/PlaceList";
import { PlacesHeatMap } from "@/features/places/PlacesHeatMap";
import { loadTreeDetailContext } from "@/lib/domain/trees/tree-detail-context";
import { parseName } from "@/lib/domain/names/persist";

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

  const pendingCount = places.filter((place) => !place.scanned).length;

  // Personnes concernées par au moins un événement lié à un lieu — pour
  // afficher « qui » au clic sur un point de la carte de chaleur, sans
  // recharger la forêt généalogique complète.
  const allPersonIds = new Set<string>();
  for (const stat of statsByPlaceId.values()) {
    for (const id of stat.personIds) allPersonIds.add(id);
  }
  const persons = allPersonIds.size
    ? await prisma.person.findMany({
        where: { id: { in: [...allPersonIds] } },
        select: { id: true, slug: true, name: true },
      })
    : [];
  const personById = new Map(
    persons.map((p) => [p.id, { slug: p.slug, displayForm: parseName(p.name).displayForm }]),
  );

  return (
    <>
      {pendingCount > 0 && (
        <p className="places-pending-banner">
          <MapPinMinusInside aria-hidden="true" size={16} />
          {t.places.pendingCount.replace("{count}", String(pendingCount))}
        </p>
      )}
      <PlacesHeatMap
        places={places.map((place) => {
          const stat = statsByPlaceId.get(place.id);
          return {
            id: place.id,
            name: place.name,
            latitude: place.latitude,
            longitude: place.longitude,
            weight: stat?.eventCount ?? 1,
            people: [...(stat?.personIds ?? [])]
              .map((id) => personById.get(id))
              .filter((p): p is { slug: string; displayForm: string } => Boolean(p)),
          };
        })}
      />
      <PlaceList
        places={places.map((place) => {
          const stat = statsByPlaceId.get(place.id);
          return {
            id: place.id,
            name: place.name,
            type: place.type,
            eventCount: stat?.eventCount ?? 0,
            personCount: stat?.personIds.size ?? 0,
            scanned: place.scanned,
            located: place.latitude !== null && place.longitude !== null,
            normalizedName:
              place.normalizedName &&
              place.normalizedName !== place.name &&
              !place.normalizedNameDismissed
                ? place.normalizedName
                : null,
            people: [...(stat?.personIds ?? [])]
              .map((id) => personById.get(id))
              .filter((p): p is { slug: string; displayForm: string } => Boolean(p)),
          };
        })}
      />
    </>
  );
}
