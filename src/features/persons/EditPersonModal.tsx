"use client";

// Modification complète d'une personne (nom, prénom, genre, date/lieu de
// naissance, statut et le cas échéant date/lieu de décès) depuis sa fiche
// détail (`/people/[slug]`) : reprend le même formulaire que la modification
// rapide de l'arbre généalogique (voir `PersonPopup.openEdit`), affiché ici
// en popup dédiée plutôt qu'en volet inline (remplace `EditPersonNameForm`,
// limité au seul nom).

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { useMessages } from "@/i18n/locale-context";
import { Button } from "@/features/ui/Button";
import { LIFE_STATUSES } from "@/lib/domain/persons/life-status";
import { formatDateValueForInput } from "@/lib/domain/dates/date-input";
import type { DateRange } from "@/lib/domain/dates/date";
import {
  PersonQuickAddForm,
  buildPersonDraftPayload,
  isPersonQuickAddValueValid,
  type PersonQuickAddValue,
} from "@/features/persons/PersonQuickAddForm";

function dateTextOf(range?: DateRange): string {
  return formatDateValueForInput(range?.start ?? range?.end);
}

export function EditPersonModal({
  personId,
  givenNames,
  surnameParts,
  prefix,
  suffix,
  gender,
  living,
  birthDate,
  birthPlace,
  deathDate,
  deathPlace,
}: {
  personId: string;
  givenNames: string[];
  surnameParts: string[];
  prefix?: string;
  suffix?: string;
  gender: string;
  living: boolean;
  birthDate?: DateRange;
  birthPlace?: string;
  deathDate?: DateRange;
  deathPlace?: string;
}) {
  const t = useMessages();
  const router = useRouter();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "error">("idle");
  const [value, setValue] = useState<PersonQuickAddValue>(() => ({
    givenNames: givenNames.join(" "),
    surnameParts: surnameParts.join(" "),
    prefix: prefix ?? "",
    suffix: suffix ?? "",
    gender,
    lifeStatus: living ? LIFE_STATUSES.LIVING : deathDate || deathPlace ? LIFE_STATUSES.DECEASED : LIFE_STATUSES.UNKNOWN,
    birthDate: dateTextOf(birthDate),
    birthPlace: birthPlace ?? "",
    deathDate: dateTextOf(deathDate),
    deathPlace: deathPlace ?? "",
  }));

  function openModal() {
    setValue({
      givenNames: givenNames.join(" "),
      surnameParts: surnameParts.join(" "),
      prefix: prefix ?? "",
      suffix: suffix ?? "",
      gender,
      lifeStatus: living ? LIFE_STATUSES.LIVING : deathDate || deathPlace ? LIFE_STATUSES.DECEASED : LIFE_STATUSES.UNKNOWN,
      birthDate: dateTextOf(birthDate),
      birthPlace: birthPlace ?? "",
      deathDate: dateTextOf(deathDate),
      deathPlace: deathPlace ?? "",
    });
    setStatus("idle");
    setOpen(true);
  }

  async function handleSubmit() {
    setStatus("saving");
    const payload = buildPersonDraftPayload(value);
    try {
      const response = await fetch(`/api/v1/persons/${personId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error();
      setOpen(false);
      setStatus("idle");
      router.refresh();
    } catch {
      setStatus("error");
    }
  }

  return (
    <>
      <Button variant="accent-soft" onClick={openModal} data-testid="edit-person-open">
        <Pencil aria-hidden="true" size={16} />
        {t.persons.editSubmit}
      </Button>
      {open && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && status !== "saving") setOpen(false);
          }}
        >
          <div
            className="modal modal-lg"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            data-testid="edit-person-modal"
          >
            <h3 id={titleId} className="event-content-modal-title">
              {t.persons.editPersonTitle}
            </h3>
            <div className="modal-body">
              <PersonQuickAddForm value={value} onChange={setValue} disabled={status === "saving"} />
            </div>
            <div className="modal-actions">
              <Button variant="ghost" onClick={() => setOpen(false)} disabled={status === "saving"}>
                {t.treeNew.cancel}
              </Button>
              <Button
                type="button"
                onClick={handleSubmit}
                disabled={status === "saving" || !isPersonQuickAddValueValid(value)}
                data-testid="edit-person-submit"
              >
                {status === "saving" ? t.treeNew.saving : t.treeNew.save}
              </Button>
            </div>
            {status === "error" && (
              <p role="alert" className="status-msg status-error">
                {t.treeNew.error}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
