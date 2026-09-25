"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { useMessages } from "@/i18n/locale-context";

/** Icône + popup pour appliquer (ou ignorer) le nom normalisé suggéré par
 * Nominatim pour un lieu, directement depuis la fiche personne — même
 * mécanisme que la liste des lieux d'un arbre (`PlaceList`), sans avoir à
 * s'y rendre. */
export function PlaceMatchBadge({ placeId, normalizedName }: { placeId: string; normalizedName: string }) {
  const t = useMessages();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<"apply" | "dismiss" | null>(null);

  async function act(action: "apply" | "dismiss") {
    setPending(action);
    try {
      const path = action === "apply" ? "normalize" : "dismiss-normalization";
      const response = await fetch(`/api/v1/places/${placeId}/${path}`, { method: "POST" });
      if (response.ok) {
        setOpen(false);
        router.refresh();
      }
    } finally {
      setPending(null);
    }
  }

  return (
    <span className="place-match-badge">
      <button
        type="button"
        className="place-match-badge-toggle"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={t.places.geocodingMatching}
        title={t.places.geocodingMatching}
      >
        <Sparkles size={13} aria-hidden="true" />
      </button>
      {/* `span` partout, pas `div`/`p` : ce composant est parfois rendu à
          l'intérieur d'un <p> (en-tête et grille d'infos de la fiche
          personne), où un bloc imbriqué casserait le HTML et, avec lui,
          l'hydratation React — le positionnement reste géré en CSS
          (`display: block`/`flex` sur ces classes). */}
      {open && (
        <span className="place-match-badge-popup">
          <span className="place-match-badge-text">
            {t.places.normalizedSuggestion.replace("{name}", normalizedName)}
          </span>
          <span className="place-match-badge-actions">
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
          </span>
        </span>
      )}
    </span>
  );
}
