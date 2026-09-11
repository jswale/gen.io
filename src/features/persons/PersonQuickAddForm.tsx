"use client";

// Formulaire de saisie rapide d'une personne (prénoms, nom, particule,
// suffixe, genre, statut, naissance/décès) : mêmes champs que la popup de
// saisie de `NewTreeWizard`, extraits ici en composant réutilisable pour les
// flux d'ajout depuis la fiche généalogique (conjoint, enfant, parent,
// frère/sœur — voir `PersonPopup`). Purement contrôlé : le formulaire ne
// gère ni son état ni l'appel réseau, laissés à l'appelant (chaque flux a un
// libellé et un comportement de soumission différents).

import { useMessages } from "@/i18n/locale-context";
import { LIFE_STATUSES } from "@/lib/domain/persons/life-status";
import { DateValueField } from "@/features/ui/DateValueField";
import { parseDateText } from "@/lib/domain/dates/date-input";

export type PersonQuickAddValue = {
  givenNames: string;
  surnameParts: string;
  prefix: string;
  suffix: string;
  gender: string;
  lifeStatus: string;
  birthDate: string;
  birthPlace: string;
  deathDate: string;
  deathPlace: string;
};

export function emptyPersonQuickAddValue(): PersonQuickAddValue {
  return {
    givenNames: "",
    surnameParts: "",
    prefix: "",
    suffix: "",
    gender: "UNKNOWN",
    lifeStatus: "UNKNOWN",
    birthDate: "",
    birthPlace: "",
    deathDate: "",
    deathPlace: "",
  };
}

/** Construit le payload attendu par `parsePersonDraft` (API) à partir de la
 * valeur du formulaire — mêmes règles que `NewTreeWizard.buildPayload` : les
 * champs de décès ne sont envoyés que si un décès est déclaré. */
export function buildPersonDraftPayload(value: PersonQuickAddValue) {
  const birthDate = parseDateText(value.birthDate);
  const deathDate = parseDateText(value.deathDate);
  return {
    name: {
      givenNames: value.givenNames
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean),
      surnameParts: value.surnameParts
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean),
      ...(value.prefix.trim() ? { prefix: value.prefix.trim() } : {}),
      ...(value.suffix.trim() ? { suffix: value.suffix.trim() } : {}),
    },
    gender: value.gender,
    ...(birthDate.ok && birthDate.value
      ? { birthDate: { start: birthDate.value } }
      : {}),
    ...(value.birthPlace.trim() ? { birthPlace: value.birthPlace.trim() } : {}),
    ...(value.lifeStatus === LIFE_STATUSES.DECEASED
      ? {
          ...(deathDate.ok && deathDate.value
            ? { deathDate: { start: deathDate.value } }
            : {}),
          ...(value.deathPlace.trim() ? { deathPlace: value.deathPlace.trim() } : {}),
        }
      : {}),
  };
}

/** Valide localement le minimum requis avant envoi : seuls les prénoms sont
 * obligatoires — le nom de famille est facultatif (toutes les cultures n'en
 * ont pas un au sens occidental). */
export function isPersonQuickAddValueValid(value: PersonQuickAddValue): boolean {
  return value.givenNames.trim() !== "";
}

export function PersonQuickAddForm({
  value,
  onChange,
  disabled = false,
}: {
  value: PersonQuickAddValue;
  onChange: (next: PersonQuickAddValue) => void;
  disabled?: boolean;
}) {
  const t = useMessages();

  function updateField(field: keyof PersonQuickAddValue, fieldValue: string) {
    onChange({ ...value, [field]: fieldValue });
  }

  return (
    <div className="person-quick-add-form">
      <div className="form-row">
        <div className="field">
          <label className="field-label">
            {t.persons.givenNamesLabel} <span className="required-mark" aria-hidden="true">*</span>
          </label>
          <input
            className="input"
            data-testid="quick-add-given"
            value={value.givenNames}
            onChange={(e) => updateField("givenNames", e.target.value)}
            placeholder={t.persons.givenNamesPlaceholder}
            disabled={disabled}
            required
          />
        </div>
        <div className="field">
          <label className="field-label">{t.persons.surnameLabel}</label>
          <input
            className="input"
            data-testid="quick-add-surname"
            value={value.surnameParts}
            onChange={(e) => updateField("surnameParts", e.target.value)}
            placeholder={t.persons.surnamePlaceholder}
            disabled={disabled}
          />
        </div>
      </div>
      <div className="form-row">
        <div className="field">
          <label className="field-label">{t.persons.prefixLabel}</label>
          <input
            className="input"
            data-testid="quick-add-prefix"
            value={value.prefix}
            onChange={(e) => updateField("prefix", e.target.value)}
            placeholder={t.persons.prefixPlaceholder}
            disabled={disabled}
          />
        </div>
        <div className="field">
          <label className="field-label">{t.persons.suffixLabel}</label>
          <input
            className="input"
            data-testid="quick-add-suffix"
            value={value.suffix}
            onChange={(e) => updateField("suffix", e.target.value)}
            placeholder={t.persons.suffixPlaceholder}
            disabled={disabled}
          />
        </div>
      </div>

      <div className="form-row">
        <div className="field">
          <label className="field-label">{t.treeNew.genderLabel}</label>
          <select
            className="input"
            data-testid="quick-add-gender"
            value={value.gender}
            onChange={(e) => updateField("gender", e.target.value)}
            disabled={disabled}
          >
            <option value="UNKNOWN">{t.treeNew.genderUnknown}</option>
            <option value="MALE">{t.treeNew.genderMale}</option>
            <option value="FEMALE">{t.treeNew.genderFemale}</option>
            <option value="NONBINARY">{t.treeNew.genderNonbinary}</option>
          </select>
        </div>

        <div className="field">
          <label className="field-label">{t.treeNew.statusLabel}</label>
          <select
            className="input"
            data-testid="quick-add-status"
            value={value.lifeStatus}
            onChange={(e) => updateField("lifeStatus", e.target.value)}
            disabled={disabled}
          >
            <option value="UNKNOWN">{t.treeNew.statusUnknown}</option>
            <option value="LIVING">{t.treeNew.statusLiving}</option>
            <option value="DECEASED">{t.treeNew.statusDeceased}</option>
          </select>
        </div>
      </div>

      <h4 className="tree-new-section">{t.treeNew.birthTitle}</h4>
      <DateValueField
        id="quick-add-birth-date"
        label={t.persons.summaryBirthDate}
        value={value.birthDate}
        onChange={(v) => updateField("birthDate", v)}
        disabled={disabled}
        testId="quick-add-birth-date"
        hidePlaceholder
        hideHint
      />
      <div className="field">
        <label className="field-label">{t.persons.summaryBirthPlace}</label>
        <input
          className="input"
          data-testid="quick-add-birth-place"
          value={value.birthPlace}
          onChange={(e) => updateField("birthPlace", e.target.value)}
          disabled={disabled}
        />
      </div>

      {value.lifeStatus === LIFE_STATUSES.DECEASED && (
        <>
          <h4 className="tree-new-section">{t.treeNew.deathTitle}</h4>
          <DateValueField
            id="quick-add-death-date"
            label={t.persons.summaryDeathDate}
            value={value.deathDate}
            onChange={(v) => updateField("deathDate", v)}
            disabled={disabled}
            testId="quick-add-death-date"
            hidePlaceholder
            hideHint
          />
          <div className="field">
            <label className="field-label">{t.persons.summaryDeathPlace}</label>
            <input
              className="input"
              data-testid="quick-add-death-place"
              value={value.deathPlace}
              onChange={(e) => updateField("deathPlace", e.target.value)}
              disabled={disabled}
            />
          </div>
        </>
      )}
    </div>
  );
}
