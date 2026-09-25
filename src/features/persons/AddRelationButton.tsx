"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CirclePlus } from "lucide-react";
import { messages } from "@/i18n/messages";
import { Button } from "@/features/ui/Button";
import { AddRelationOverlay } from "@/features/genealogy-v3/GenealogyPersonPanel";
import { PersonPopup, type AddMode } from "@/features/genealogy-v3/PersonPopup";
import type { GenealogyPerson } from "@/lib/domain/genealogy-v3/tree-v3";

/** Bouton « Ajouter une relation » de la fiche personne : ouvre la même
 * grille visuelle (`AddRelationOverlay`) que le bouton « Ajouter » de
 * l'arbre v3 (voir `GenealogyPersonPanel.AddRelationButton`), plutôt qu'un
 * menu déroulant dédié qui aurait fini par diverger de ce popup — le choix
 * ouvre ensuite le même popup d'ajout (`PersonPopup`, v3) directement sur ce
 * type, sans passer par la page dédiée `/trees/[slug]/relations` (supprimée)
 * ni par l'aperçu détail, redondant ici. */
export function AddRelationButton({
  treeId,
  person,
  hasFather,
  hasMother,
  canAddSibling,
  activeSpouseId,
  isCenter,
}: {
  treeId: string;
  person: GenealogyPerson;
  hasFather: boolean;
  hasMother: boolean;
  canAddSibling: boolean;
  activeSpouseId?: string;
  isCenter: boolean;
}) {
  const router = useRouter();
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [addMode, setAddMode] = useState<AddMode | null>(null);
  const [addGender, setAddGender] = useState<"MALE" | "FEMALE" | null>(null);

  return (
    <>
      <Button
        type="button"
        variant="accent-soft"
        data-testid="add-relation-menu-btn"
        onClick={() => setOverlayOpen(true)}
      >
        <CirclePlus aria-hidden="true" size={16} />
        {messages.persons.addRelationAction}
      </Button>
      {overlayOpen && (
        <AddRelationOverlay
          person={person}
          hasFather={hasFather}
          hasMother={hasMother}
          canAddSibling={canAddSibling}
          onSelect={(mode, genderHint) => {
            setOverlayOpen(false);
            setAddMode(mode);
            setAddGender(genderHint ?? null);
          }}
          onClose={() => setOverlayOpen(false)}
        />
      )}
      {addMode && (
        <PersonPopup
          treeId={treeId}
          person={person}
          canAddSibling={canAddSibling}
          activeSpouseId={activeSpouseId}
          initialMode={addMode}
          initialGender={addGender ?? undefined}
          isCenter={isCenter}
          onClose={() => {
            setAddMode(null);
            setAddGender(null);
          }}
          onAdded={() => router.refresh()}
          onEdited={() => router.refresh()}
          onCenterChanged={() => router.refresh()}
        />
      )}
    </>
  );
}
