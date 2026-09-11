"use client";

// Étoile « personne centrale de l'arbre » dans l'en-tête de la fiche
// personne complète (`/people/[slug]`) : pleine si c'est elle, vide et
// cliquable sinon (clic → `POST /api/v1/trees/[id]/root-person`). Même icône
// que le discriminant visuel de l'arbre généalogique (`PersonBlock.isCenter`,
// itération 16k) — cohérence entre les deux surfaces.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Star } from "lucide-react";
import { messages } from "@/i18n/messages";

export function RootPersonStar({
  treeId,
  personId,
  isRootPerson,
}: {
  treeId: string;
  personId: string;
  isRootPerson: boolean;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);

  async function handleClick() {
    if (isRootPerson || saving) return;
    setSaving(true);
    const response = await fetch(`/api/v1/trees/${treeId}/root-person`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ personId }),
    });
    if (response.ok) {
      router.refresh();
    } else {
      setSaving(false);
    }
  }

  const label = isRootPerson
    ? messages.persons.isRootPerson
    : messages.persons.setAsRootPerson;

  return (
    <button
      type="button"
      className={`root-person-star${isRootPerson ? " root-person-star-active" : ""}`}
      onClick={handleClick}
      disabled={isRootPerson || saving}
      title={label}
      aria-label={label}
      aria-pressed={isRootPerson}
      data-testid="root-person-star"
    >
      <Star aria-hidden="true" size={20} fill={isRootPerson ? "currentColor" : "none"} />
    </button>
  );
}
