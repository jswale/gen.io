"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useMessages } from "@/i18n/locale-context";
import { PersonDetailsToggle } from "@/features/import-export/PersonDetailsToggle";
import { contextLabel, relationLabel } from "@/features/import-export/gedcom-merge-labels";
import type { NewPersonCandidate } from "@/lib/domain/import-export/gedcom-merge";

export function NewPersonRow({
  candidate,
  included,
  onToggle,
  attachedTo,
  onAttach,
  attachedDiff,
}: {
  candidate: NewPersonCandidate;
  included: boolean;
  onToggle: (included: boolean) => void;
  /** Fiche existante choisie (`null` : créer une nouvelle personne). */
  attachedTo: string | null;
  onAttach: (personId: string | null) => void;
  /** Détail des champs à trancher pour la fiche choisie. */
  attachedDiff?: ReactNode;
}) {
  const t = useMessages();
  const options = candidate.existingOptions ?? [];

  return (
    <div className={`new-person-row${included ? "" : " new-person-row--excluded"}`}>
      <label>
        <input
          type="checkbox"
          className="input-check"
          checked={included}
          onChange={(event) => onToggle(event.target.checked)}
          aria-label={t.gedcomMerge.includeCandidate.replace("{name}", candidate.displayForm)}
        />
      </label>
      <div>
        {candidate.details ? (
          <PersonDetailsToggle name={candidate.displayForm} details={candidate.details}>
            <span className="new-person-name">{candidate.displayForm}</span>
          </PersonDetailsToggle>
        ) : (
          <span className="new-person-name">{candidate.displayForm}</span>
        )}
      </div>
      <div className="new-person-dates">{candidate.datesLabel}</div>
      <div className="new-person-relation">
        {relationLabel(t, candidate.relationKind, candidate.gender, candidate.relationNames)}
      </div>
      {options.length > 0 && (
        <div className="new-person-duplicate">
          <label className="new-person-attach-label">
            <span>{t.gedcomMerge.attachLabel}</span>
            <select
              className="input"
              value={attachedTo ?? ""}
              onChange={(event) => onAttach(event.target.value || null)}
            >
              <option value="">{t.gedcomMerge.attachCreateNew}</option>
              {options.map((option) => (
                <option key={option.personId} value={option.personId}>
                  {option.strength === "STRONG" ? "★ " : ""}
                  {option.displayForm}
                  {option.datesLabel ? ` (${option.datesLabel})` : ""} — {contextLabel(t, option)}
                </option>
              ))}
            </select>
          </label>
          {attachedTo && (
            <Link href={`/people/${options.find((o) => o.personId === attachedTo)?.slug ?? ""}`}>
              {t.gedcomMerge.attachOpenRecord}
            </Link>
          )}
        </div>
      )}
      {attachedDiff && <div className="new-person-attached-diff">{attachedDiff}</div>}
    </div>
  );
}
