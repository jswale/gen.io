"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck } from "lucide-react";
import { useMessages } from "@/i18n/locale-context";

/** Marque une relation de certitude inconnue comme confirmée, depuis la
 * liste « Relations à confirmer » de l'aperçu de l'arbre — même schéma
 * qu'`Appliquer` pour les suggestions de nom de lieu (`PlaceList`). */
export function ConfirmRelationButton({ relationId }: { relationId: string }) {
  const t = useMessages();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function confirm() {
    setPending(true);
    try {
      const response = await fetch(`/api/v1/relations/${relationId}/confirm`, { method: "POST" });
      if (response.ok) router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      className="relations-confirm-action"
      onClick={confirm}
      disabled={pending}
    >
      <CircleCheck aria-hidden="true" size={16} />
      {pending ? t.trees.relationConfirming : t.trees.relationConfirmAction}
    </button>
  );
}
