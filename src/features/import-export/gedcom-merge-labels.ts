// Traduction, côté client, des clés machine-readable produites par le
// rapprochement serveur (`gedcom-merge.ts`) — la donnée persistée ne porte
// aucun texte figé dans une langue, seulement des clés (`FieldKey`,
// `RelationKind`) et des valeurs déjà formatées (dates, lieux, noms).

import type { Messages } from "@/i18n/messages";
import type { ExistingOption, FieldKey, RelationKind } from "@/lib/domain/import-export/gedcom-merge";
import type { Gender } from "@/lib/domain/persons/gender";

export function fieldLabel(t: Messages, key: FieldKey): string {
  switch (key) {
    case "givenNames":
      return t.gedcomMerge.fieldGivenNames;
    case "surnameParts":
      return t.gedcomMerge.fieldSurnameParts;
    case "gender":
      return t.gedcomMerge.fieldGender;
    case "birthDate":
      return t.gedcomMerge.fieldBirthDate;
    case "birthPlace":
      return t.gedcomMerge.fieldBirthPlace;
    case "deathDate":
      return t.gedcomMerge.fieldDeathDate;
    case "deathPlace":
      return t.gedcomMerge.fieldDeathPlace;
  }
}

export function genderLabel(t: Messages, value: string): string {
  switch (value) {
    case "MALE":
      return t.treeNew.genderMale;
    case "FEMALE":
      return t.treeNew.genderFemale;
    case "NONBINARY":
      return t.treeNew.genderNonbinary;
    default:
      return t.treeNew.genderUnknown;
  }
}

/** Formate la valeur affichée d'un champ (déjà une chaîne côté serveur,
 * sauf le sexe : conservé comme code brut — MALE/FEMALE/… — pour rester
 * traduisible ici plutôt que figé dans la langue de création de la
 * session). */
export function fieldValueLabel(t: Messages, key: FieldKey, value: string | null): string {
  if (value === null) return t.gedcomMerge.emptyValue;
  return key === "gender" ? genderLabel(t, value) : value;
}

export function relationLabel(
  t: Messages,
  kind: RelationKind,
  gender: Gender,
  names: string[],
): string {
  const joined = names.join(" & ");
  switch (kind) {
    case "CHILD":
      return t.gedcomMerge.relationChildOf.replace("{names}", joined);
    case "SPOUSE":
      return (
        gender === "MALE"
          ? t.gedcomMerge.relationSpouseMale
          : gender === "FEMALE"
            ? t.gedcomMerge.relationSpouseFemale
            : t.gedcomMerge.relationSpouseNeutral
      ).replace("{names}", joined);
    case "PARENT":
      return (
        gender === "MALE"
          ? t.gedcomMerge.relationParentMale
          : gender === "FEMALE"
            ? t.gedcomMerge.relationParentFemale
            : t.gedcomMerge.relationParentNeutral
      ).replace("{names}", joined);
    case "SIBLING":
      return (
        gender === "MALE"
          ? t.gedcomMerge.relationSiblingMale
          : gender === "FEMALE"
            ? t.gedcomMerge.relationSiblingFemale
            : t.gedcomMerge.relationSiblingNeutral
      ).replace("{names}", joined);
    case "CHAIN": {
      const anchor = names[names.length - 1];
      const path = names.slice(0, -1);
      return path.length > 0
        ? t.gedcomMerge.relationChain.replace("{anchor}", anchor).replace("{path}", path.join(" → "))
        : t.gedcomMerge.relationUnknown;
    }
    case "UNKNOWN":
      return t.gedcomMerge.relationUnknown;
  }
}

export function contextLabel(t: Messages, option: ExistingOption): string {
  const anchor = option.anchorName ?? "";
  switch (option.contextKind) {
    case "SIBLING":
      return t.gedcomMerge.contextSibling.replace("{anchor}", anchor);
    case "SPOUSE":
      return t.gedcomMerge.contextSpouse.replace("{anchor}", anchor);
    case "PARENT":
      return t.gedcomMerge.contextParent.replace("{anchor}", anchor);
    case "SIMILAR":
      return t.gedcomMerge.contextSimilar;
  }
}
