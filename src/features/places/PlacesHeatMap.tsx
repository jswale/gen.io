"use client";

import { useEffect, useRef, useState } from "react";
import { Flame, Maximize, Minimize } from "lucide-react";
import "leaflet/dist/leaflet.css";
import { useMessages } from "@/i18n/locale-context";
import { Card } from "@/features/ui/Card";
import { simplifyPlaceName } from "@/lib/domain/places/simplify-name";

export type HeatMapPerson = {
  slug: string;
  displayForm: string;
};

export type HeatMapPlace = {
  id: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  weight: number;
  people: HeatMapPerson[];
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function placePopupHtml(place: HeatMapPlace): string {
  const items = place.people
    .map(
      (person) =>
        `<li><a href="/people/${escapeHtml(person.slug)}">${escapeHtml(person.displayForm)}</a></li>`,
    )
    .join("");
  return `<div class="place-heatmap-popup"><p class="place-heatmap-popup-name" title="${escapeHtml(place.name)}">${escapeHtml(simplifyPlaceName(place.name))}</p><ul class="place-heatmap-popup-people">${items}</ul></div>`;
}

/** Carte de chaleur des lieux d'un arbre : intensité proportionnelle au
 * nombre d'événements par lieu (`weight`), pour repérer d'un coup d'œil les
 * zones où se concentre l'histoire familiale. Les lieux déjà géocodés
 * s'affichent immédiatement ; les autres sont résolus à la demande, un par
 * un côté client (limite de débit Nominatim), sur le même principe que
 * `PersonPlacesMap`. */
export function PlacesHeatMap({ places }: { places: HeatMapPlace[] }) {
  const t = useMessages();
  const mapElementRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<import("leaflet").Map | undefined>(undefined);
  const [resolved, setResolved] = useState<(HeatMapPlace & { latitude: number; longitude: number })[]>(() =>
    places.filter(
      (p): p is HeatMapPlace & { latitude: number; longitude: number } =>
        p.latitude !== null && p.longitude !== null,
    ),
  );
  const [remaining, setRemaining] = useState(
    places.filter((p) => p.latitude === null || p.longitude === null).length,
  );
  const [unresolved, setUnresolved] = useState<HeatMapPlace[]>([]);
  const [showUnresolved, setShowUnresolved] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === mapElementRef.current);
      // Le conteneur change de taille en entrant/sortant du plein écran :
      // Leaflet doit recalculer ses dimensions internes, sinon la carte
      // reste rendue à l'ancienne taille (tuiles tronquées ou décalées).
      mapInstanceRef.current?.invalidateSize();
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void mapElementRef.current?.requestFullscreen();
    }
  }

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
          } else if (!cancelled) {
            setUnresolved((prev) => [...prev, place]);
          }
        } catch {
          if (!cancelled) setUnresolved((prev) => [...prev, place]);
        } finally {
          if (!cancelled) setRemaining((n) => n - 1);
        }
      }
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

    void import("leaflet").then(async () => {
      if (disposed || !mapElementRef.current) return;

      // Leaflet s'expose déjà lui-même sur `window.L` (effet de bord de son
      // propre bundle UMD). leaflet.heat n'a pas de wrapper UMD : il mutate
      // directement cette variable globale (`L.heatLayer = …`) plutôt que
      // d'exporter quoi que ce soit — on doit donc lire `window.L` (l'objet
      // réel et mutable) plutôt que l'espace de noms ES retourné par notre
      // propre `import("leaflet")`, qui a un jeu de liaisons figé et
      // n'expose jamais les propriétés ajoutées dynamiquement après coup.
      await import("leaflet.heat");
      if (disposed || !mapElementRef.current) return;
      const L = (window as unknown as { L: typeof import("leaflet") }).L;

      map = L.map(mapElementRef.current, { scrollWheelZoom: true });
      mapInstanceRef.current = map;
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);

      const maxWeight = Math.max(...resolved.map((p) => p.weight), 1);
      const points: [number, number, number][] = resolved.map((p) => [
        p.latitude,
        p.longitude,
        p.weight,
      ]);
      // `minOpacity` sert de plancher de visibilité : sans lui, le calcul
      // interne de Leaflet.heat atténue fortement l'intensité à faible zoom
      // (vue du monde entier), rendant la carte quasi invisible tant qu'on
      // n'a pas zoomé sur une zone précise.
      L.heatLayer(points, {
        radius: 30,
        blur: 20,
        max: maxWeight,
        minOpacity: 0.45,
        gradient: { 0.2: "#4f6ef7", 0.45: "#a855f7", 0.7: "#f97316", 1: "#ef4444" },
      }).addTo(map);

      // Points superposés à la carte de chaleur : rayon et opacité croissent
      // avec le nombre d'événements du lieu, pour distinguer d'un coup
      // d'œil les lieux ponctuels des lieux les plus fréquentés.
      const accentColor =
        getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#4f6ef7";
      resolved.forEach((place) => {
        const intensity = place.weight / maxWeight;
        L.circleMarker([place.latitude, place.longitude], {
          radius: 4 + Math.sqrt(intensity) * 14,
          color: accentColor,
          weight: 1,
          opacity: 0.5 + intensity * 0.4,
          fillColor: accentColor,
          fillOpacity: 0.2 + intensity * 0.4,
        })
          .bindPopup(placePopupHtml(place))
          .addTo(map!);
      });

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
      mapInstanceRef.current = undefined;
    };
  }, [resolved]);

  return (
    <Card padded>
      <h3 className="person-summary-card-title">
        <Flame aria-hidden="true" />
        {t.places.heatmapTitle}
      </h3>
      {resolved.length === 0 && (
        <p className="person-relations-empty">
          {remaining > 0 ? t.places.heatmapLocating : t.places.heatmapEmpty}
        </p>
      )}
      {resolved.length > 0 && (
        <>
          <div className="place-heatmap-wrap">
            <div ref={mapElementRef} className="place-heatmap" data-testid="places-heatmap" />
            <button
              type="button"
              className="place-heatmap-fullscreen"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? t.places.heatmapExitFullscreen : t.places.heatmapFullscreen}
              title={isFullscreen ? t.places.heatmapExitFullscreen : t.places.heatmapFullscreen}
            >
              {isFullscreen ? <Minimize size={16} aria-hidden="true" /> : <Maximize size={16} aria-hidden="true" />}
            </button>
          </div>
          {remaining > 0 && (
            <p className="person-places-map-locating">
              {t.places.heatmapLocatingCount.replace("{count}", String(remaining))}
            </p>
          )}
        </>
      )}
      {unresolved.length > 0 && (
        <div className="place-heatmap-unresolved">
          <button
            type="button"
            className="place-heatmap-unresolved-toggle"
            onClick={() => setShowUnresolved((v) => !v)}
          >
            {t.places.heatmapUnresolved.replace("{count}", String(unresolved.length))}
          </button>
          {showUnresolved && (
            <ul className="place-heatmap-unresolved-list">
              {unresolved.map((place) => (
                <li key={place.id} title={place.name}>
                  {simplifyPlaceName(place.name)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}
