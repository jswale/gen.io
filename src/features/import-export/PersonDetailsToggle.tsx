"use client";

import { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { useMessages } from "@/i18n/locale-context";
import {
  fieldLabel,
  fieldValueLabel,
} from "@/features/import-export/gedcom-merge-labels";
import {
  FIELD_KEYS,
  type PersonDetails,
} from "@/lib/domain/import-export/gedcom-merge";

/** Caret repliable affichant le détail d'une personne (nom, sexe, naissance,
 * décès) pour aider à décider si elle correspond à une autre. */
export function PersonDetailsToggle({
  name,
  details,
  children,
}: {
  name: string;
  details: PersonDetails;
  /** Libellé affiché à droite du caret (nom, lien…). */
  children: ReactNode;
}) {
  const t = useMessages();
  const [open, setOpen] = useState(false);

  return (
    <div className="person-details-block">
      <div className="person-details-head">
        <button
          type="button"
          className="person-details-caret"
          aria-expanded={open}
          aria-label={`${t.gedcomMerge.detailsToggle} : ${name}`}
          onClick={() => setOpen((v) => !v)}
        >
          <ChevronRight
            size={16}
            aria-hidden="true"
            className={open ? "person-details-caret-open" : undefined}
          />
        </button>
        {children}
      </div>
      {open && (
        <dl className="person-details">
          {FIELD_KEYS.map((key) => (
            <div key={key} className="person-details-row">
              <dt>{fieldLabel(t, key)}</dt>
              <dd
                className={
                  details[key] === null ? "field-diff-value--empty" : undefined
                }
              >
                {fieldValueLabel(t, key, details[key])}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
