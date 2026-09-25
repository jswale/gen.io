"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import "leaflet/dist/leaflet.css";
import { useMessages } from "@/i18n/locale-context";
import { Card } from "@/features/ui/Card";
import { simplifyPlaceName } from "@/lib/domain/places/simplify-name";

export type PersonPlaceEvent = {
  type: string;
  dateLabel?: string;
};

export type PersonPlace = {
  id: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  events: PersonPlaceEvent[];
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function placePopupHtml(place: PersonPlace): string {
  const items = place.events
    .map(
      (event) =>
        `<li>${event.dateLabel ? `${escapeHtml(event.dateLabel)} — ` : ""}${escapeHtml(event.type)}</li>`,
    )
    .join("");
  return `<div class="person-place-popup"><p class="person-place-popup-name" title="${escapeHtml(place.name)}">${escapeHtml(simplifyPlaceName(place.name))}</p><ul class="person-place-popup-events">${items}</ul></div>`;
}

/** Angle (en degrés, sens horaire depuis l'axe horizontal) d'un segment
 * lat/lng, pour orienter la flèche affichée à mi-chemin — approximation
 * planaire suffisante à l'échelle d'un trajet de vie. */
function bearingDegrees(from: [number, number], to: [number, number]): number {
  const dx = to[1] - from[1];
  const dy = -(to[0] - from[0]);
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

/** Carte des lieux connus d'une personne (uniquement ses propres
 * événements). Les lieux déjà géocodés (latitude/longitude en base)
 * s'affichent immédiatement ; les autres sont résolus à la demande, un par
 * un, via l'API de géocodage (limite de débit Nominatim), et ajoutés à la
 * carte au fur et à mesure. Le trajet chronologique entre les lieux datés
 * est tracé sous forme de flèches. */
export function PersonPlacesMap({ places, placeOrder }: { places: PersonPlace[]; placeOrder: string[] }) {
  const t = useMessages();
  const mapElementRef = useRef<HTMLDivElement>(null);
  const [resolved, setResolved] = useState<(PersonPlace & { latitude: number; longitude: number })[]>(() =>
    places.filter(
      (p): p is PersonPlace & { latitude: number; longitude: number } =>
        p.latitude !== null && p.longitude !== null,
    ),
  );
  const [locating, setLocating] = useState(
    places.some((p) => p.latitude === null || p.longitude === null),
  );

  useEffect(() => {
    let cancelled = false;
    const missing = places.filter((p) => p.latitude === null || p.longitude === null);
    if (missing.length === 0) return;

    async function resolveMissing() {
      for (const place of missing) {
        if (cancelled) return;
        try {
          const response = await fetch(`/api/v1/places/${place.id}/geocode`, { method: "POST" });
          if (response.ok && !cancelled) {
            const coords = (await response.json()) as { latitude: number; longitude: number };
            setResolved((prev) => [...prev, { ...place, ...coords }]);
          }
        } catch {
          // Lieu non localisable : simplement ignoré sur la carte.
        }
      }
      if (!cancelled) setLocating(false);
    }

    void resolveMissing();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- résolution à faire une seule fois pour le jeu de lieux initial
  }, []);

  useEffect(() => {
    if (!mapElementRef.current || resolved.length === 0) return;
    let map: import("leaflet").Map | undefined;
    let disposed = false;

    void import("leaflet").then((L) => {
      if (disposed || !mapElementRef.current) return;

      const resolvedById = new Map(resolved.map((place) => [place.id, place]));

      const icon = L.divIcon({
        className: "person-place-marker",
        html: '<span class="person-place-marker-dot" aria-hidden="true"></span>',
        iconSize: [14, 14],
        iconAnchor: [7, 7],
      });

      map = L.map(mapElementRef.current, { scrollWheelZoom: false });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);

      resolved.forEach((place) => {
        L.marker([place.latitude, place.longitude], { icon, title: place.name })
          .bindPopup(placePopupHtml(place))
          .addTo(map!);
      });

      // Trajet chronologique : la séquence de lieux datés, restreinte à
      // ceux déjà géocodés (les lieux en attente de géocodage rejoignent le
      // trajet au fur et à mesure de leur résolution).
      const orderedCoords: [number, number][] = [];
      for (const placeId of placeOrder) {
        const place = resolvedById.get(placeId);
        if (!place) continue;
        const point: [number, number] = [place.latitude, place.longitude];
        const last = orderedCoords[orderedCoords.length - 1];
        if (!last || last[0] !== point[0] || last[1] !== point[1]) orderedCoords.push(point);
      }

      if (orderedCoords.length > 1) {
        const accentColor =
          getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#4f6ef7";
        L.polyline(orderedCoords, {
          color: accentColor,
          weight: 2,
          opacity: 0.7,
          dashArray: "6 6",
        }).addTo(map);

        for (let i = 0; i < orderedCoords.length - 1; i += 1) {
          const from = orderedCoords[i];
          const to = orderedCoords[i + 1];
          const midpoint: [number, number] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
          const angle = bearingDegrees(from, to);
          const arrowIcon = L.divIcon({
            className: "person-place-arrow",
            html: `<span class="person-place-arrow-glyph" style="transform: rotate(${angle}deg)" aria-hidden="true">➤</span>`,
            iconSize: [16, 16],
            iconAnchor: [8, 8],
          });
          L.marker(midpoint, { icon: arrowIcon, interactive: false, keyboard: false }).addTo(map!);
        }
      }

      if (resolved.length === 1) {
        map.setView([resolved[0].latitude, resolved[0].longitude], 10);
      } else {
        map.fitBounds(L.latLngBounds(resolved.map((p) => [p.latitude, p.longitude])), {
          padding: [24, 24],
        });
      }
    });

    return () => {
      disposed = true;
      map?.remove();
    };
  }, [resolved, placeOrder]);

  return (
    <Card padded>
      <h3 className="person-summary-card-title">
        <MapPin aria-hidden="true" />
        {t.persons.summaryPlacesTitle}
      </h3>
      {resolved.length === 0 ? (
        <p className="person-relations-empty">
          {locating ? t.persons.summaryPlacesLocating : t.persons.summaryPlacesEmpty}
        </p>
      ) : (
        <>
          <div ref={mapElementRef} className="person-places-map" data-testid="person-places-map" />
          {locating && <p className="person-places-map-locating">{t.persons.summaryPlacesLocating}</p>}
        </>
      )}
    </Card>
  );
}
