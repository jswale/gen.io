"use client";

import { useMessages } from "@/i18n/locale-context";
import { EmptyState } from "@/features/ui/EmptyState";

export type PlaceListItem = {
  id: string;
  name: string;
  type: string;
  eventCount: number;
  personCount: number;
};

export function PlaceList({ places }: { places: PlaceListItem[] }) {
  const t = useMessages();

  if (places.length === 0) {
    return (
      <EmptyState testId="empty-places" title={t.places.empty} subtitle={t.places.emptySubtitle} />
    );
  }

  return (
    <ul className="place-grid" data-testid="place-list">
      {places.map((place) => (
        <li key={place.id}>
          <div className="place-card">
            <span className="place-card-name">{place.name}</span>
            <div className="place-card-meta">
              <span>{t.places.eventCount.replace("{count}", String(place.eventCount))}</span>
              <span>{t.places.personCount.replace("{count}", String(place.personCount))}</span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
