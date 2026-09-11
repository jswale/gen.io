"use client";

// Bouton « Ajouter un contenu » de la carte Contenu (fiche personne) : ouvre
// la même popup que le lien « + Ajouter du contenu ici » de chaque événement
// de la chronologie (voir `AddEventContentModal`), mais sans événement
// présélectionné — le rattachement à un événement y est optionnel.

import { useState } from "react";
import { CirclePlus } from "lucide-react";
import { messages } from "@/i18n/messages";
import { Button } from "@/features/ui/Button";
import { AddEventContentModal } from "@/features/events/AddEventContentModal";
import { buildEventOptions, type ChronologyEvent } from "@/features/events/PersonChronology";

export function AddContentButton({
  treeId,
  personId,
  personName,
  events,
}: {
  treeId: string;
  personId: string;
  personName: string;
  events: ChronologyEvent[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="accent-soft" type="button" onClick={() => setOpen(true)}>
        <CirclePlus aria-hidden="true" size={16} />
        {messages.persons.summaryAddContentAction}
      </Button>
      {open && (
        <AddEventContentModal
          treeId={treeId}
          personId={personId}
          personName={personName}
          events={buildEventOptions(events)}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
