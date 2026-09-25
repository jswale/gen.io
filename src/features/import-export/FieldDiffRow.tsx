"use client";

import { useMessages } from "@/i18n/locale-context";
import { fieldLabel, fieldValueLabel } from "@/features/import-export/gedcom-merge-labels";
import type { FieldDiff } from "@/lib/domain/import-export/gedcom-merge";

export function FieldDiffRow({
  field,
  onChange,
}: {
  field: FieldDiff;
  onChange: (source: "existing" | "import") => void;
}) {
  const t = useMessages();

  return (
    <div className="field-diff-row">
      <div className="field-diff-label">{fieldLabel(t, field.key)}</div>
      <div className={`field-diff-value${field.existingValue === null ? " field-diff-value--empty" : ""}`}>
        {fieldValueLabel(t, field.key, field.existingValue)}
      </div>
      <div className="field-diff-value field-diff-value--import">
        {fieldValueLabel(t, field.key, field.importedValue)}
      </div>
      <div className="field-diff-toggle" role="group" aria-label={fieldLabel(t, field.key)}>
        <button
          type="button"
          className="field-diff-toggle-option"
          aria-pressed={field.chosenSource === "existing"}
          onClick={() => onChange("existing")}
        >
          {t.gedcomMerge.choiceExisting}
        </button>
        <button
          type="button"
          className="field-diff-toggle-option"
          aria-pressed={field.chosenSource === "import"}
          onClick={() => onChange("import")}
        >
          {t.gedcomMerge.choiceImport}
        </button>
      </div>
    </div>
  );
}
