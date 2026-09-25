"use client";

import Link from "next/link";
import { useMessages } from "@/i18n/locale-context";
import type { ParentConflict } from "@/lib/domain/import-export/gedcom-merge";

/** `null` : ignorer le lien ; sinon id du parent existant à remplacer. */
export type ParentConflictChoice = string | null;

export function ParentConflictRow({
  conflict,
  choice,
  onChange,
}: {
  conflict: ParentConflict;
  choice: ParentConflictChoice;
  onChange: (choice: ParentConflictChoice) => void;
}) {
  const t = useMessages();

  return (
    <div className="parent-conflict-row">
      <div>
        <div className="new-person-name">
          {t.gedcomMerge.parentConflictText
            .replace("{parent}", conflict.parentName)
            .replace("{child}", "")}
          <Link href={`/people/${conflict.childSlug}`}>{conflict.childName}</Link>
        </div>
        <div className="person-diff-meta">
          {t.gedcomMerge.parentConflictExisting.replace(
            "{names}",
            conflict.existingParents.map((p) => p.displayForm).join(", "),
          )}
        </div>
      </div>
      <div className="field-diff-toggle" role="group" aria-label={conflict.childName}>
        <button
          type="button"
          className="field-diff-toggle-option"
          aria-pressed={choice === null}
          onClick={() => onChange(null)}
        >
          {t.gedcomMerge.parentConflictIgnore}
        </button>
        {conflict.existingParents.map((parent) => (
          <button
            key={parent.personId}
            type="button"
            className="field-diff-toggle-option"
            aria-pressed={choice === parent.personId}
            onClick={() => onChange(parent.personId)}
          >
            {t.gedcomMerge.parentConflictReplace.replace("{name}", parent.displayForm)}
          </button>
        ))}
      </div>
    </div>
  );
}
