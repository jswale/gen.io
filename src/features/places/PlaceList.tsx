"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MapPinCheck, MapPinOff, MapPinMinusInside } from "lucide-react";
import { useMessages } from "@/i18n/locale-context";
import { EmptyState } from "@/features/ui/EmptyState";
import { simplifyPlaceName } from "@/lib/domain/places/simplify-name";

export type PlaceListPerson = {
  slug: string;
  displayForm: string;
};

export type PlaceListItem = {
  id: string;
  name: string;
  type: string;
  eventCount: number;
  personCount: number;
  scanned: boolean;
  located: boolean;
  // Adresse reconstruite par Nominatim lors du géocodage, différente du nom
  // actuel — `null` si aucune suggestion n'est disponible, si elle est déjà
  // identique au nom courant, ou si l'utilisateur l'a ignorée (voir
  // `lib/domain/places/geocode.ts`).
  normalizedName: string | null;
  people: PlaceListPerson[];
};

function GeocodingStatusIcon({ scanned, located, label }: { scanned: boolean; located: boolean; label: string }) {
  const Icon = !scanned ? MapPinMinusInside : located ? MapPinCheck : MapPinOff;
  const statusClass = !scanned ? "pending" : located ? "located" : "unlocated";
  return (
    <span className={`place-card-status place-card-status-${statusClass}`} title={label}>
      <Icon aria-label={label} size={16} />
    </span>
  );
}

/** Nom normalisé proposé par Nominatim pour un lieu saisi de façon
 * hétérogène (« Bemay - France », « Beaumont sur oise »…) — jamais
 * appliqué automatiquement, seulement sur action explicite ici. */
function NormalizeSuggestion({ placeId, normalizedName }: { placeId: string; normalizedName: string }) {
  const t = useMessages();
  const router = useRouter();
  const [pending, setPending] = useState<"apply" | "dismiss" | null>(null);

  async function act(action: "apply" | "dismiss") {
    setPending(action);
    try {
      const path = action === "apply" ? "normalize" : "dismiss-normalization";
      const response = await fetch(`/api/v1/places/${placeId}/${path}`, { method: "POST" });
      if (response.ok) router.refresh();
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="place-card-suggestion">
      <p className="place-card-suggestion-text">
        {t.places.normalizedSuggestion.replace("{name}", normalizedName)}
      </p>
      <div className="place-card-suggestion-actions">
        <button
          type="button"
          className="place-card-suggestion-apply"
          onClick={() => act("apply")}
          disabled={pending !== null}
        >
          {pending === "apply" ? t.places.normalizedApplying : t.places.normalizedApply}
        </button>
        <button
          type="button"
          className="place-card-suggestion-dismiss"
          onClick={() => act("dismiss")}
          disabled={pending !== null}
        >
          {t.places.normalizedIgnore}
        </button>
      </div>
    </div>
  );
}

/** Compte de personnes concernées par un lieu, cliquable : mène directement
 * au profil s'il n'y en a qu'une, sinon déplie la liste sur place. */
function PersonCountControl({ people, label }: { people: PlaceListPerson[]; label: string }) {
  const [open, setOpen] = useState(false);

  if (people.length === 0) {
    return <span>{label}</span>;
  }
  if (people.length === 1) {
    return (
      <Link href={`/people/${people[0].slug}`} className="place-card-person-link">
        {label}
      </Link>
    );
  }
  return (
    <span className="place-card-person-popover">
      <button
        type="button"
        className="place-card-person-toggle"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        {label}
      </button>
      {open && (
        <ul className="place-card-person-list">
          {people.map((person) => (
            <li key={person.slug}>
              <Link href={`/people/${person.slug}`}>{person.displayForm}</Link>
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}

type GeocodingFilter = "all" | "located" | "pending" | "unlocated" | "matching";

function statusOf(place: PlaceListItem): Exclude<GeocodingFilter, "all" | "matching"> {
  if (!place.scanned) return "pending";
  return place.located ? "located" : "unlocated";
}

export function PlaceList({ places }: { places: PlaceListItem[] }) {
  const t = useMessages();
  const [filter, setFilter] = useState<GeocodingFilter>("all");

  if (places.length === 0) {
    return (
      <EmptyState testId="empty-places" title={t.places.empty} subtitle={t.places.emptySubtitle} />
    );
  }

  const counts = { all: places.length, located: 0, pending: 0, unlocated: 0, matching: 0 };
  for (const place of places) {
    counts[statusOf(place)] += 1;
    if (place.normalizedName) counts.matching += 1;
  }

  const filters: { key: GeocodingFilter; label: string }[] = [
    { key: "all", label: t.places.filterAll },
    { key: "located", label: t.places.geocodingLocated },
    { key: "matching", label: t.places.geocodingMatching },
    { key: "pending", label: t.places.geocodingPending },
    { key: "unlocated", label: t.places.geocodingUnlocated },
  ];

  const visiblePlaces =
    filter === "all"
      ? places
      : filter === "matching"
        ? places.filter((place) => Boolean(place.normalizedName))
        : places.filter((place) => statusOf(place) === filter);

  return (
    <>
      <div className="place-filter-bar" role="group" aria-label={t.places.filterAll}>
        {filters.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            className={`place-filter-chip${filter === key ? " place-filter-chip-active" : ""}`}
            onClick={() => setFilter(key)}
          >
            {label} <span className="place-filter-chip-count">{counts[key]}</span>
          </button>
        ))}
      </div>
      {visiblePlaces.length === 0 ? (
        <EmptyState testId="empty-places-filtered" title={t.places.filterEmpty} />
      ) : (
        <ul className="place-grid" data-testid="place-list">
          {visiblePlaces.map((place) => (
            <li key={place.id}>
              <div className="place-card">
                <GeocodingStatusIcon
                  scanned={place.scanned}
                  located={place.located}
                  label={
                    !place.scanned
                      ? t.places.geocodingPending
                      : place.located
                        ? t.places.geocodingLocated
                        : t.places.geocodingUnlocated
                  }
                />
                <span className="place-card-name" title={place.name}>
                  {simplifyPlaceName(place.name)}
                </span>
                <div className="place-card-meta">
                  <span>{t.places.eventCount.replace("{count}", String(place.eventCount))}</span>
                  <PersonCountControl
                    people={place.people}
                    label={t.places.personCount.replace("{count}", String(place.personCount))}
                  />
                </div>
                {place.normalizedName && (
                  <NormalizeSuggestion placeId={place.id} normalizedName={place.normalizedName} />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
