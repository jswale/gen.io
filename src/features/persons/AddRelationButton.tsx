"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CirclePlus } from "lucide-react";
import { messages } from "@/i18n/messages";
import { AddMenuButton, PersonPopup, type AddMode } from "@/features/genealogy/PersonPopup";
import type { GenealogyPerson } from "@/lib/domain/genealogy/tree";

/** Bouton « Ajouter une relation » de la fiche personne : un bouton à menu
 * déroulant (même composant que le bouton « Ajouter » du popup dans l'arbre
 * généalogique — voir `AddMenuButton`) listant conjoint/enfant/père/mère/
 * frère-sœur ; le menu s'affiche en premier, puis le choix ouvre le même
 * popup d'ajout que dans l'arbre (voir `PersonPopup`), directement sur ce
 * type — sans passer par la page dédiée `/trees/[slug]/relations`
 * (supprimée) ni par l'aperçu détail, redondant ici. */
export function AddRelationButton({
  treeId,
  person,
  canAddSibling,
  activeSpouseId,
  isCenter,
}: {
  treeId: string;
  person: GenealogyPerson;
  canAddSibling: boolean;
  activeSpouseId?: string;
  isCenter: boolean;
}) {
  const router = useRouter();
  const [addMode, setAddMode] = useState<AddMode | null>(null);

  return (
    <>
      <AddMenuButton
        canAddSibling={canAddSibling}
        variant="accent-soft"
        label={
          <>
            <CirclePlus aria-hidden="true" size={16} />
            {messages.persons.addRelationAction}
          </>
        }
        testId="add-relation-menu-btn"
        onSelect={setAddMode}
      />
      {addMode && (
        <PersonPopup
          treeId={treeId}
          person={person}
          canAddSibling={canAddSibling}
          activeSpouseId={activeSpouseId}
          initialMode={addMode}
          isCenter={isCenter}
          onClose={() => setAddMode(null)}
          onAdded={() => router.refresh()}
          onEdited={() => router.refresh()}
          onCenterChanged={() => router.refresh()}
        />
      )}
    </>
  );
}
