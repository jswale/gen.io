"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { useMessages } from "@/i18n/locale-context";
import { Card } from "@/features/ui/Card";
import { FieldDiffRow } from "@/features/import-export/FieldDiffRow";
import { fieldLabel } from "@/features/import-export/gedcom-merge-labels";
import type { PersonDiff } from "@/lib/domain/import-export/gedcom-merge";

// Palette d'avatars déterministe (même personne = même couleur d'une
// exécution à l'autre) : simple somme des codes de caractères de son id,
// pas de dépendance externe pour un hash.
const AVATAR_COLORS = ["#3b6fd6", "#e0609f", "#2f9e6f", "#c2711d", "#7c5cd6", "#0e9aa7"];

function avatarColorFor(id: string): string {
  let sum = 0;
  for (let i = 0; i < id.length; i += 1) sum += id.charCodeAt(i);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

export function PersonDiffCard({
  personDiff,
  onFieldChange,
  onBulkChoose,
}: {
  personDiff: PersonDiff;
  onFieldChange: (key: PersonDiff["fields"][number]["key"], source: "existing" | "import") => void;
  onBulkChoose: (source: "existing" | "import") => void;
}) {
  const t = useMessages();
  const identicalLabels = personDiff.identicalFieldKeys.map((key) => fieldLabel(t, key));

  return (
    <Card className="person-diff-card" data-testid="person-diff-card">
      <div className="person-diff-header">
        <div className="person-diff-identity">
          <div className="person-diff-avatar" style={{ background: avatarColorFor(personDiff.personId) }}>
            {personDiff.avatarInitials}
          </div>
          <div>
            <div className="person-diff-name">
              <Link href={`/people/${personDiff.slug}`}>{personDiff.displayForm}</Link>
            </div>
            {personDiff.datesLabel && <div className="person-diff-meta">{personDiff.datesLabel}</div>}
          </div>
        </div>
        <div className="gedcom-merge-bulk-actions">
          <button type="button" className="gedcom-merge-bulk-action" onClick={() => onBulkChoose("existing")}>
            {t.gedcomMerge.keepExisting}
          </button>
          <button type="button" className="gedcom-merge-bulk-action" onClick={() => onBulkChoose("import")}>
            {t.gedcomMerge.replaceAll}
          </button>
        </div>
      </div>

      {personDiff.fields.length > 0 && (
        <div className="person-diff-fields-head">
          <div>{t.gedcomMerge.columnField}</div>
          <div>{t.gedcomMerge.columnExisting}</div>
          <div>{t.gedcomMerge.columnImported}</div>
          <div>{t.gedcomMerge.columnChoice}</div>
        </div>
      )}

      {personDiff.fields.map((field) => (
        <FieldDiffRow key={field.key} field={field} onChange={(source) => onFieldChange(field.key, source)} />
      ))}

      {identicalLabels.length > 0 && (
        <p className="person-diff-identical-summary">
          <Check size={13} aria-hidden="true" />
          {identicalLabels.length === 1
            ? t.gedcomMerge.identicalFieldsOne.replace("{labels}", identicalLabels[0])
            : t.gedcomMerge.identicalFieldsMany
                .replace("{count}", String(identicalLabels.length))
                .replace("{labels}", identicalLabels.join(", "))}
        </p>
      )}
    </Card>
  );
}
