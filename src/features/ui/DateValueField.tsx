"use client";

import { messages } from "@/i18n/messages";
import { parseDateText } from "@/lib/domain/dates/date-input";

/** Champ de date réutilisable : année seule, mois/année ou jour/mois/année
 * complet — le même composant est utilisé partout où l'on saisit une date
 * (faits, ajout rapide de personne dans l'arbre, assistant de création
 * d'arbre) au lieu de champs année/mois/jour séparés ou d'une simple année.
 * Contrôlé : le texte brut reste dans l'état de l'appelant, qui le convertit
 * en `DateValue` via `parseDateText` au moment de la soumission. */
export function DateValueField({
  id,
  label,
  value,
  onChange,
  disabled = false,
  testId,
  hidePlaceholder = false,
  hideHint = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  testId?: string;
  hidePlaceholder?: boolean;
  hideHint?: boolean;
}) {
  const touched = value.trim() !== "";
  const invalid = touched && !parseDateText(value).ok;

  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="date-value-row">
        <input
          id={id}
          className="input"
          data-testid={testId}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={hidePlaceholder ? undefined : messages.events.datePlaceholder}
          aria-invalid={invalid}
          disabled={disabled}
        />
      </div>
      {!hideHint && <p className="field-hint">{messages.events.dateHint}</p>}
      {invalid && (
        <p role="alert" className="status-msg status-error">
          {messages.events.dateInvalid}
        </p>
      )}
    </div>
  );
}
