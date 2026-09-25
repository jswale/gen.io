// Rapprochement d'un fichier GEDCOM avec un arbre déjà peuplé (fusion,
// distincte de l'import direct de `route.ts` qui crée toujours les
// personnes manquantes sans jamais rien mettre à jour). Le rapprochement se
// fait ici par nom normalisé strictement identique — une heuristique fine
// (nom + date de naissance approchée, identifiant GEDCOM stable d'un import
// précédent…) reste à définir séparément ; cette fonction ne fait que
// produire l'écran de restitution à partir du rapprochement le plus simple
// possible.
//
// Les libellés affichés (champ, lien de parenté) ne sont PAS traduits ici :
// seules des clés machine-readable (`key`, `relationKind`) sont produites,
// à charge du composant client de les traduire dans la langue de
// l'utilisateur — comme le reste de l'app sépare toujours la donnée de sa
// présentation. Les valeurs de champ (dates, lieux) sont en revanche déjà
// formatées en texte affichable, au même niveau de fidélité linguistique que
// le reste de l'app (`formatDateValue` ne formate qu'en français).

import { prisma } from "@/lib/db/prisma";
import { createName, normalizeForSearch } from "@/lib/domain/names/name";
import { parseName } from "@/lib/domain/names/persist";
import { formatDateValue, type DateValue } from "@/lib/domain/dates/date";
import type { Gender } from "@/lib/domain/persons/gender";
import { EVENT_TYPES } from "@/lib/domain/events/event";
import type { GedcomParsed, GedcomPerson } from "@/lib/domain/import-export/gedcom";

export const FIELD_KEYS = [
  "givenNames",
  "surnameParts",
  "gender",
  "birthDate",
  "birthPlace",
  "deathDate",
  "deathPlace",
] as const;

export type FieldKey = (typeof FIELD_KEYS)[number];

export type FieldDiff = {
  key: FieldKey;
  existingValue: string | null;
  importedValue: string | null;
  chosenSource: "existing" | "import";
};

export type PersonDiff = {
  /** Xref de la personne du fichier GEDCOM à l'origine du rapprochement —
   * nécessaire à l'application de la fusion pour retrouver ses valeurs
   * structurées dans `GedcomImportSession.parsed` (les `FieldDiff` ne
   * portent que des chaînes déjà formatées, pas les `DateValue` d'origine). */
  importedXref: string;
  personId: string;
  slug: string;
  displayForm: string;
  datesLabel: string;
  avatarInitials: string;
  fields: FieldDiff[];
  /** Clés des champs identiques des deux côtés — non détaillés dans l'UI,
   * juste résumés (voir le nom du type dans la demande initiale :
   * `identicalFieldLabels`, ici des clés traduites côté client). */
  identicalFieldKeys: FieldKey[];
};

/** Détail d'une personne (valeurs déjà formatées ; sexe : code brut), pour
 * comparer d'un coup d'œil une fiche existante et une personne du fichier. */
export type PersonDetails = Record<FieldKey, string | null>;

export type RelationKind = "CHILD" | "PARENT" | "SPOUSE" | "SIBLING" | "CHAIN" | "UNKNOWN";

/** Fiche existante proposée pour rattacher une nouvelle personne plutôt que
 * d'en créer une : voisine dans la famille (enfant, conjoint·e ou parent
 * d'une personne déjà rapprochée) ou simplement de nom/dates proches. */
export type ExistingOption = {
  personId: string;
  slug: string;
  displayForm: string;
  datesLabel: string;
  contextKind: "SIBLING" | "SPOUSE" | "PARENT" | "SIMILAR";
  /** Personne rapprochée qui motive le contexte (absente pour `SIMILAR`). */
  anchorName?: string;
  strength: "STRONG" | "WEAK";
  /** Champs qui diffèrent entre cette fiche et la personne importée, à
   * trancher si l'utilisateur choisit de s'y rattacher (même modèle que les
   * fiches à vérifier). */
  fields: FieldDiff[];
  identicalFieldKeys: FieldKey[];
};

export type NewPersonCandidate = {
  tempId: string;
  displayForm: string;
  datesLabel: string;
  gender: Gender;
  relationKind: RelationKind;
  /** Noms justifiant la déduction. Pour `CHILD`/`PARENT`/`SPOUSE`/`SIBLING` :
   * 1 ou 2 noms de personnes déjà existantes (ex. les deux parents d'un
   * enfant rattaché à un couple entièrement rapproché). Pour `CHAIN` : la
   * chaîne complète de noms, dans l'ordre, des autres nouvelles personnes
   * traversées jusqu'à l'ancre existante (dernier élément). Vide si
   * `relationKind` est `UNKNOWN`. */
  relationNames: string[];
  included: boolean;
  /** Fiches existantes entre lesquelles l'utilisateur peut choisir de
   * rattacher cette personne au lieu de la créer (triées par pertinence). */
  existingOptions?: ExistingOption[];
  details?: PersonDetails;
  /** Option présélectionnée (signal fort) ; absente : « créer une nouvelle
   * personne » reste le choix par défaut. */
  suggestedPersonId?: string;
};

/** Un lien parent-enfant du fichier qui ferait d'un parent supplémentaire le
 * troisième d'une fiche existante déjà pourvue de deux parents. */
export type ParentConflict = {
  childXref: string;
  childName: string;
  childSlug: string;
  parentXref: string;
  parentName: string;
  existingParents: { personId: string; slug: string; displayForm: string }[];
};

/** Enfants à ajouter à une famille dont au moins un parent est déjà dans
 * l'arbre, présentés en regard des enfants déjà existants de ces parents
 * pour repérer ceux qui correspondent. */
export type ChildGroup = {
  familyXref: string;
  parentNames: string[];
  existingChildren: {
    personId: string;
    slug: string;
    displayForm: string;
    datesLabel: string;
    details: PersonDetails;
    /** Xref de la personne du fichier déjà rapprochée à cette fiche. */
    matchedXref?: string;
  }[];
  /** Xref des nouvelles personnes (enfants) de cette famille. */
  candidateXrefs: string[];
};

export type GedcomMergeDiff = {
  personDiffs: PersonDiff[];
  /** Absent des sessions créées avant cette fonctionnalité. */
  childGroups?: ChildGroup[];
  /** Absent des sessions créées avant cette fonctionnalité. */
  parentConflicts?: ParentConflict[];
  newPersonCandidates: NewPersonCandidate[];
  identicalCount: number;
};

export type ExistingPersonRecord = {
  id: string;
  slug: string;
  name: unknown;
  gender: string;
  eventParticipations: {
    role: string;
    event: { type: string; date: unknown; place: { name: string } | null };
  }[];
};

type BirthDeath = {
  birthDate?: DateValue;
  birthPlace?: string;
  deathDate?: DateValue;
  deathPlace?: string;
};

export function extractBirthDeath(person: ExistingPersonRecord): BirthDeath {
  const result: BirthDeath = {};
  for (const participation of person.eventParticipations) {
    if (participation.role !== "PRIMARY") continue;
    const { event } = participation;
    const date = event.date as { start?: DateValue } | null;
    if (event.type === EVENT_TYPES.BIRTH && result.birthDate === undefined) {
      if (date?.start) result.birthDate = date.start;
      if (event.place?.name) result.birthPlace = event.place.name;
    } else if (event.type === EVENT_TYPES.DEATH && result.deathDate === undefined) {
      if (date?.start) result.deathDate = date.start;
      if (event.place?.name) result.deathPlace = event.place.name;
    }
  }
  return result;
}

function initialsOf(displayForm: string): string {
  const words = displayForm.split(/\s+/).filter(Boolean);
  return (words[0]?.[0] ?? "") + (words[1]?.[0] ?? words[0]?.[1] ?? "");
}

function datesLabelOf(birth?: DateValue, death?: DateValue): string {
  const start = birth ? formatDateValue(birth) : "?";
  const end = death ? formatDateValue(death) : "?";
  if (!birth && !death) return "";
  return `${start} – ${end}`;
}

// Au-delà de cet écart (en années), deux homonymes ne sont plus considérés
// comme la même personne — deux « Sarah SWALE » nées à 275 ans d'écart, par
// exemple, ne doivent jamais être confondues même si aucune autre personne
// du même nom n'existe côté import pour trancher autrement.
const MATCH_YEAR_TOLERANCE = 10;

export function groupByNormalizedName(existing: ExistingPersonRecord[]): Map<string, ExistingPersonRecord[]> {
  const map = new Map<string, ExistingPersonRecord[]>();
  for (const person of existing) {
    const key = parseName(person.name).normalized;
    const list = map.get(key);
    if (list) list.push(person);
    else map.set(key, [person]);
  }
  return map;
}

/** Écart d'années entre une personne importée et une personne existante :
 * naissance si les deux l'ont, à défaut décès si les deux l'ont ; `undefined`
 * si aucune date commune ne permet de comparer. */
function yearDistance(imported: GedcomPerson, existing: ExistingPersonRecord): number | undefined {
  const { birthDate, deathDate } = extractBirthDeath(existing);
  if (imported.birthDate && birthDate) return Math.abs(imported.birthDate.year - birthDate.year);
  if (imported.deathDate && deathDate) return Math.abs(imported.deathDate.year - deathDate.year);
  return undefined;
}

/**
 * Choisit, parmi les personnes existantes partageant le même nom (ou un nom
 * très proche) qu'une personne importée, celle dont l'année de naissance (à
 * défaut de décès) est la plus proche de la sienne. Dès qu'une année est
 * comparable des deux côtés, un écart supérieur à `MATCH_YEAR_TOLERANCE` ans
 * exclut le candidat, même s'il est seul : une « Jane SWALE » née en 1695 ne
 * doit jamais être rapprochée de celle née en 1807. Sans aucune date
 * comparable, un unique homonyme reste rapproché (pour proposer une fiche à
 * enrichir) ; plusieurs homonymes sans date pour trancher : aucun candidat
 * n'est retenu (mieux vaut une nouvelle personne qu'une fusion hasardeuse).
 */
export function pickBestMatch(
  candidates: ExistingPersonRecord[] | undefined,
  imported: GedcomPerson,
): ExistingPersonRecord | undefined {
  if (!candidates || candidates.length === 0) return undefined;

  let best: { candidate: ExistingPersonRecord; distance: number } | undefined;
  for (const candidate of candidates) {
    const distance = yearDistance(imported, candidate);
    if (distance === undefined) continue;
    if (!best || distance < best.distance) best = { candidate, distance };
  }
  if (best) return best.distance <= MATCH_YEAR_TOLERANCE ? best.candidate : undefined;
  return candidates.length === 1 ? candidates[0] : undefined;
}

// Tolérance de rapprochement orthographique, essayée seulement quand aucun
// homonyme exact n'existe — coquille de saisie, lettre doublée/manquante,
// variante d'accent (ex. « Josette Lechevalier » importé vs « Josette
// LECHEVALLIER » dans l'arbre : distance de Levenshtein 1, clairement la
// même personne). Deux bornes combinées pour rester prudent : un nombre
// d'éditions absolu ET relatif à la longueur du nom, sinon deux noms courts
// très différents ("Jo" / "Le") passeraient sous le seuil absolu.
const FUZZY_MAX_DISTANCE = 2;
const FUZZY_MAX_RATIO = 0.2;

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const row = new Array<number>(n + 1);
  for (let j = 0; j <= n; j += 1) row[j] = j;
  for (let i = 1; i <= m; i += 1) {
    let prevDiag = row[0];
    row[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const temp = row[j];
      row[j] = a[i - 1] === b[j - 1] ? prevDiag : 1 + Math.min(prevDiag, row[j], row[j - 1]);
      prevDiag = temp;
    }
  }
  return row[n];
}

function findFuzzyCandidates(existing: ExistingPersonRecord[], importedNormalized: string): ExistingPersonRecord[] {
  return existing.filter((person) => {
    const normalized = parseName(person.name).normalized;
    const distance = levenshteinDistance(normalized, importedNormalized);
    if (distance === 0 || distance > FUZZY_MAX_DISTANCE) return false;
    return distance / Math.max(normalized.length, importedNormalized.length) <= FUZZY_MAX_RATIO;
  });
}

/**
 * Rapproche une personne importée d'une personne existante : nom normalisé
 * strictement identique en priorité (voir `pickBestMatch`) ; à défaut,
 * repli sur un rapprochement orthographique tolérant (voir
 * `findFuzzyCandidates`) — seulement s'il n'existait AUCUN homonyme exact,
 * pour ne jamais court-circuiter une ambiguïté déjà détectée entre
 * plusieurs homonymes exacts par une comparaison plus approximative encore.
 */
export function matchExistingPerson(
  existing: ExistingPersonRecord[],
  existingByNormalizedName: Map<string, ExistingPersonRecord[]>,
  imported: GedcomPerson,
  importedNormalized: string,
): ExistingPersonRecord | undefined {
  const exactCandidates = existingByNormalizedName.get(importedNormalized);
  const exactMatch = pickBestMatch(exactCandidates, imported);
  if (exactMatch) return exactMatch;
  if (exactCandidates && exactCandidates.length > 0) return undefined; // homonymes exacts ambigus : pas de repli flou

  const fuzzy = findFuzzyCandidates(existing, importedNormalized);
  if (fuzzy.length > 0) return pickBestMatch(fuzzy, imported);

  return pickBestMatch(findGivenNameSubsetCandidates(existing, imported), imported);
}

function givenNameTokens(names: string[]): string[] {
  return names.flatMap((n) => normalizeForSearch(n).split(/[\s,]+/)).filter(Boolean);
}

/** Même nom de famille, prénoms dont l'un est inclus dans l'autre
 * (« Blanche MERGEY » existante vs « Raymonde Blanche MERGEY » importée) :
 * un prénom composé ou complété ne doit pas créer un doublon. Sexes
 * incompatibles exclus ; l'année (voir `pickBestMatch`) départage ensuite. */
function findGivenNameSubsetCandidates(existing: ExistingPersonRecord[], imported: GedcomPerson): ExistingPersonRecord[] {
  const importedSurname = normalizeForSearch(imported.surnameParts.join(" "));
  const importedTokens = givenNameTokens(imported.givenNames);
  if (!importedSurname || importedTokens.length === 0) return [];
  return existing.filter((person) => {
    const name = parseName(person.name);
    if (normalizeForSearch(name.surnameParts.join(" ")) !== importedSurname) return false;
    if (person.gender !== "UNKNOWN" && imported.gender !== "UNKNOWN" && person.gender !== imported.gender) return false;
    const tokens = givenNameTokens(name.givenNames);
    if (tokens.length === 0) return false;
    const [small, large] = tokens.length <= importedTokens.length ? [tokens, importedTokens] : [importedTokens, tokens];
    return small.every((t) => large.includes(t));
  });
}

// 1 (année seule) < 2 (année + mois) < 3 (date complète).
function dateSpecificity(date: DateValue): number {
  if (date.day) return 3;
  if (date.month) return 2;
  return 1;
}

/** Une date importée plus précise (jour et/ou mois connus en plus) qu'une
 * date existante incomplète, mais sur la même année, mérite d'être proposée
 * par défaut plutôt que l'existante — demande utilisateur (ex. « 1909 »
 * existant vs « 1er mai 1909 » importé). Année différente : aucune
 * présomption, l'existant reste préféré par défaut comme pour tout autre
 * champ renseigné. */
function importedDateIsMorePreciseSameYear(existing: DateValue | undefined, imported: DateValue | undefined): boolean {
  if (!existing || !imported || existing.year !== imported.year) return false;
  return dateSpecificity(imported) > dateSpecificity(existing);
}

function defaultChosenSource(
  key: FieldKey,
  existingValue: string | null,
  existingPerson: BirthDeath,
  importedPerson: BirthDeath,
): "existing" | "import" {
  if (existingValue === null) return "import";
  if (key === "birthDate" && importedDateIsMorePreciseSameYear(existingPerson.birthDate, importedPerson.birthDate)) {
    return "import";
  }
  if (key === "deathDate" && importedDateIsMorePreciseSameYear(existingPerson.deathDate, importedPerson.deathDate)) {
    return "import";
  }
  return "existing";
}

function fieldValueString(
  key: FieldKey,
  person: { givenNames: string[]; surnameParts: string[]; gender: Gender } & BirthDeath,
): string | null {
  switch (key) {
    case "givenNames":
      return person.givenNames.join(" ") || null;
    case "surnameParts":
      return person.surnameParts.join(" ") || null;
    case "gender":
      return person.gender;
    case "birthDate":
      return person.birthDate ? formatDateValue(person.birthDate) : null;
    case "birthPlace":
      return person.birthPlace ?? null;
    case "deathDate":
      return person.deathDate ? formatDateValue(person.deathDate) : null;
    case "deathPlace":
      return person.deathPlace ?? null;
  }
}

type DiffablePerson = { givenNames: string[]; surnameParts: string[]; gender: Gender } & BirthDeath;

/** Champs qui diffèrent entre une fiche existante et une personne importée,
 * plus les clés des champs identiques. */
function detailsOf(person: DiffablePerson): PersonDetails {
  return Object.fromEntries(FIELD_KEYS.map((key) => [key, fieldValueString(key, person)])) as PersonDetails;
}

function diffFields(existingPerson: DiffablePerson, importedPerson: DiffablePerson): { fields: FieldDiff[]; identicalFieldKeys: FieldKey[] } {
  const fields: FieldDiff[] = [];
  const identicalFieldKeys: FieldKey[] = [];
  for (const key of FIELD_KEYS) {
    const existingValue = fieldValueString(key, existingPerson);
    const importedValue = fieldValueString(key, importedPerson);
    // Comparaison insensible à la casse : une différence de casse seule
    // (« Paris » vs « paris ») ne justifie pas une fiche à vérifier —
    // demande utilisateur.
    if ((existingValue ?? "").toLocaleLowerCase() === (importedValue ?? "").toLocaleLowerCase()) {
      if (existingValue !== null) identicalFieldKeys.push(key);
      continue;
    }
    // Rien à importer : une valeur absente du fichier ne peut pas enrichir
    // la fiche existante — demande utilisateur.
    if (importedValue === null) continue;
    fields.push({
      key,
      existingValue,
      importedValue,
      chosenSource: defaultChosenSource(key, existingValue, existingPerson, importedPerson),
    });
  }
  return { fields, identicalFieldKeys };
}

/** Rapproche les personnes d'un fichier GEDCOM parsé avec celles déjà
 * présentes dans l'arbre `treeId`, et produit le résultat affiché par
 * l'écran de comparaison. */
export async function buildGedcomMergeDiff(treeId: string, parsed: GedcomParsed): Promise<GedcomMergeDiff> {
  const existing = (await prisma.person.findMany({
    where: { memberships: { some: { treeId } } },
    select: {
      id: true,
      slug: true,
      name: true,
      gender: true,
      eventParticipations: {
        select: {
          role: true,
          event: { select: { type: true, date: true, place: { select: { name: true } } } },
        },
      },
    },
  })) as ExistingPersonRecord[];

  const existingByNormalizedName = groupByNormalizedName(existing);

  const personDiffs: PersonDiff[] = [];
  const matchedXrefs = new Set<string>();
  // Nom d'affichage existant par xref importé, pour les libellés de lien de
  // parenté des nouvelles personnes ci-dessous.
  const existingDisplayByXref = new Map<string, string>();

  // Un rapprochement par personne importée, puis un seul gagnant par fiche
  // existante : si deux personnes du fichier visent la même fiche (deux
  // « William SWALE » proches, par exemple), seule la plus proche en année
  // de naissance la conserve, l'autre redevient une nouvelle personne.
  const bestForExisting = new Map<string, { imported: GedcomPerson; distance: number }>();
  const matchByXref = new Map<string, ExistingPersonRecord>();
  for (const imported of parsed.persons) {
    const importedName = createName({ givenNames: imported.givenNames, surnameParts: imported.surnameParts });
    const match = matchExistingPerson(existing, existingByNormalizedName, imported, importedName.normalized);
    if (!match) continue;
    const distance = yearDistance(imported, match) ?? Number.MAX_SAFE_INTEGER;
    const current = bestForExisting.get(match.id);
    if (!current || distance < current.distance) {
      bestForExisting.set(match.id, { imported, distance });
    }
    matchByXref.set(imported.xref, match);
  }

  for (const imported of parsed.persons) {
    const match = matchByXref.get(imported.xref);
    if (!match || bestForExisting.get(match.id)?.imported.xref !== imported.xref) continue;

    matchedXrefs.add(imported.xref);
    const matchName = parseName(match.name);
    existingDisplayByXref.set(imported.xref, matchName.displayForm);
    const existingBD = extractBirthDeath(match);
    const existingPerson = {
      givenNames: matchName.givenNames,
      surnameParts: matchName.surnameParts,
      gender: match.gender as Gender,
      ...existingBD,
    };
    const importedPerson = {
      givenNames: imported.givenNames,
      surnameParts: imported.surnameParts,
      gender: imported.gender as Gender,
      birthDate: imported.birthDate,
      birthPlace: imported.birthPlace,
      deathDate: imported.deathDate,
      deathPlace: imported.deathPlace,
    };

    const { fields, identicalFieldKeys } = diffFields(existingPerson, importedPerson);

    if (fields.length === 0) continue; // fiche identique : comptée à part, jamais listée en détail.

    personDiffs.push({
      importedXref: imported.xref,
      personId: match.id,
      slug: match.slug,
      displayForm: matchName.displayForm,
      datesLabel: datesLabelOf(existingBD.birthDate, existingBD.deathDate),
      avatarInitials: initialsOf(matchName.displayForm),
      fields,
      identicalFieldKeys,
    });
  }

  const identicalCount = parsed.persons.filter(
    (p) => matchedXrefs.has(p.xref) && !personDiffs.some((d) => d.importedXref === p.xref),
  ).length;

  // Nom d'affichage de CHAQUE personne du fichier (rapprochée ou non), pour
  // nommer les nouvelles personnes intermédiaires d'une chaîne multi-niveaux
  // (voir `nearestMatchedPath` ci-dessous) — `existingDisplayByXref` ne
  // couvre que les personnes déjà rapprochées.
  const importedDisplayByXref = new Map<string, string>();
  for (const person of parsed.persons) {
    importedDisplayByXref.set(person.xref, createName({ givenNames: person.givenNames, surnameParts: person.surnameParts }).displayForm);
  }
  const familyAdjacency = buildFamilyAdjacency(parsed);
  const chainPaths = nearestMatchedPath(familyAdjacency, matchedXrefs);

  const winnerIdByXref = new Map<string, string>();
  for (const [xref, match] of matchByXref) {
    if (bestForExisting.get(match.id)?.imported.xref === xref) winnerIdByXref.set(xref, match.id);
  }
  const optionsByXref = await findExistingOptions(treeId, parsed, existing, matchedXrefs, winnerIdByXref);

  const newPersonCandidates = parsed.persons
    .filter((p) => !matchedXrefs.has(p.xref))
    .map((person) => {
      const direct = buildNewPersonCandidate(person, parsed, matchedXrefs, existingDisplayByXref);
      const options = optionsByXref.get(person.xref);
      const withDuplicate = options?.length
        ? {
            ...direct,
            existingOptions: options,
            ...(options[0].strength === "STRONG" ? { suggestedPersonId: options[0].personId } : {}),
          }
        : direct;
      if (direct.relationKind !== "UNKNOWN") return withDuplicate;

      const path = chainPaths.get(person.xref);
      if (!path || path.length === 0) return withDuplicate;
      return {
        ...withDuplicate,
        relationKind: "CHAIN" as const,
        relationNames: path.map((xref) => existingDisplayByXref.get(xref) ?? importedDisplayByXref.get(xref) ?? "?"),
      };
    });

  const parentConflicts = await findParentConflicts(treeId, parsed, existing, winnerIdByXref, importedDisplayByXref);

  const childGroups = await findChildGroups(treeId, parsed, existing, matchedXrefs, winnerIdByXref);

  return { personDiffs, childGroups, parentConflicts, newPersonCandidates, identicalCount };
}

async function findChildGroups(
  treeId: string,
  parsed: GedcomParsed,
  existing: ExistingPersonRecord[],
  matchedXrefs: Set<string>,
  winnerIdByXref: Map<string, string>,
): Promise<ChildGroup[]> {
  const relations = await prisma.relation.findMany({
    where: { treeId, type: "PARENT_CHILD" },
    select: { participations: { select: { personId: true, role: true } } },
  });
  const childrenByParent = new Map<string, Set<string>>();
  for (const relation of relations) {
    const parents = relation.participations.filter((p) => p.role === "PARENT").map((p) => p.personId);
    const children = relation.participations.filter((p) => p.role === "CHILD").map((p) => p.personId);
    for (const parent of parents) {
      const set = childrenByParent.get(parent) ?? new Set<string>();
      for (const child of children) set.add(child);
      childrenByParent.set(parent, set);
    }
  }
  const existingById = new Map(existing.map((p) => [p.id, p]));
  const xrefByWinnerId = new Map([...winnerIdByXref].map(([xref, id]) => [id, xref]));

  const groups: ChildGroup[] = [];
  for (const family of parsed.families) {
    const parentIds = [family.husband, family.wife]
      .map((xref) => (xref ? winnerIdByXref.get(xref) : undefined))
      .filter((id): id is string => Boolean(id));
    const candidateXrefs = family.children.filter((xref) => !matchedXrefs.has(xref));
    if (parentIds.length === 0 || candidateXrefs.length === 0) continue;

    const childIds = new Set<string>();
    for (const parentId of parentIds) for (const id of childrenByParent.get(parentId) ?? []) childIds.add(id);
    if (childIds.size === 0) continue;

    const existingChildren = [...childIds]
      .map((id) => existingById.get(id))
      .filter((record): record is ExistingPersonRecord => Boolean(record))
      .map((record) => ({ record, bd: extractBirthDeath(record) }))
      .sort((a, b) => (a.bd.birthDate?.year ?? Infinity) - (b.bd.birthDate?.year ?? Infinity))
      .map(({ record, bd }) => ({
        personId: record.id,
        slug: record.slug,
        displayForm: parseName(record.name).displayForm,
        datesLabel: datesLabelOf(bd.birthDate, bd.deathDate),
        details: detailsOf({
          givenNames: parseName(record.name).givenNames,
          surnameParts: parseName(record.name).surnameParts,
          gender: record.gender as Gender,
          ...bd,
        }),
        matchedXref: xrefByWinnerId.get(record.id),
      }));

    groups.push({
      familyXref: family.xref,
      parentNames: parentIds.map((id) => parseName(existingById.get(id)!.name).displayForm),
      existingChildren,
      candidateXrefs,
    });
  }
  return groups;
}

async function findParentConflicts(
  treeId: string,
  parsed: GedcomParsed,
  existing: ExistingPersonRecord[],
  winnerIdByXref: Map<string, string>,
  importedDisplayByXref: Map<string, string>,
): Promise<ParentConflict[]> {
  const relations = await prisma.relation.findMany({
    where: { treeId, type: "PARENT_CHILD" },
    select: { participations: { select: { personId: true, role: true } } },
  });
  const parentsByChild = new Map<string, Set<string>>();
  for (const relation of relations) {
    const parents = relation.participations.filter((p) => p.role === "PARENT").map((p) => p.personId);
    for (const child of relation.participations.filter((p) => p.role === "CHILD")) {
      const set = parentsByChild.get(child.personId) ?? new Set<string>();
      for (const parent of parents) set.add(parent);
      parentsByChild.set(child.personId, set);
    }
  }
  const existingById = new Map(existing.map((p) => [p.id, p]));

  const conflicts: ParentConflict[] = [];
  const seen = new Set<string>();
  for (const family of parsed.families) {
    for (const childXref of family.children) {
      const childId = winnerIdByXref.get(childXref);
      const knownParents = childId ? parentsByChild.get(childId) : undefined;
      if (!childId || !knownParents || knownParents.size < 2) continue;
      for (const parentXref of [family.husband, family.wife]) {
        if (!parentXref) continue;
        const parentId = winnerIdByXref.get(parentXref);
        if (parentId && knownParents.has(parentId)) continue;
        const key = `${childXref}:${parentXref}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const child = existingById.get(childId)!;
        conflicts.push({
          childXref,
          childName: parseName(child.name).displayForm,
          childSlug: child.slug,
          parentXref,
          parentName: importedDisplayByXref.get(parentXref) ?? "?",
          existingParents: [...knownParents].map((id) => {
            const p = existingById.get(id);
            return { personId: id, slug: p?.slug ?? "", displayForm: p ? parseName(p.name).displayForm : "?" };
          }),
        });
      }
    }
  }
  return conflicts;
}

/** Graphe non orienté des liens familiaux d'un fichier GEDCOM (conjoints,
 * parent-enfant), utilisé pour retrouver — potentiellement à plusieurs
 * niveaux — le chemin le plus court d'une nouvelle personne vers une
 * personne déjà rapprochée (voir `nearestMatchedPath`). Les liens de
 * fratrie ne sont pas ajoutés explicitement : deux enfants d'une même
 * famille restent à distance 2 (via leur parent commun), ce qui suffit au
 * plus court chemin. */
function buildFamilyAdjacency(parsed: GedcomParsed): Map<string, string[]> {
  const adjacency = new Map<string, string[]>();
  function addDirectedEdge(from: string, to: string) {
    const neighbors = adjacency.get(from);
    if (neighbors) neighbors.push(to);
    else adjacency.set(from, [to]);
  }
  function addEdge(a: string | undefined, b: string | undefined) {
    if (!a || !b || a === b) return;
    addDirectedEdge(a, b);
    addDirectedEdge(b, a);
  }
  for (const family of parsed.families) {
    addEdge(family.husband, family.wife);
    for (const child of family.children) {
      addEdge(family.husband, child);
      addEdge(family.wife, child);
    }
  }
  return adjacency;
}

/**
 * Parcours en largeur multi-sources (une source par personne déjà
 * rapprochée, toutes à distance 0) : calcule, pour chaque nouvelle personne
 * du fichier, le chemin le plus court vers l'ancre rapprochée la plus
 * proche — au-delà du seul voisinage direct (conjoint/parent/enfant/fratrie)
 * déjà couvert par `buildNewPersonCandidate`. Le chemin retourné est la
 * liste ordonnée des xref traversés depuis cette personne (exclue) jusqu'à
 * l'ancre incluse ; sa longueur est la distance. Les personnes déjà
 * rapprochées n'apparaissent pas comme clés (rien à leur déduire).
 */
function nearestMatchedPath(adjacency: Map<string, string[]>, matchedXrefs: Set<string>): Map<string, string[]> {
  const nextHopTowardsAnchor = new Map<string, string>();
  const visited = new Set<string>(matchedXrefs);
  const queue: string[] = [...matchedXrefs];
  let head = 0;
  while (head < queue.length) {
    const current = queue[head];
    head += 1;
    for (const neighbor of adjacency.get(current) ?? []) {
      if (visited.has(neighbor)) continue;
      visited.add(neighbor);
      nextHopTowardsAnchor.set(neighbor, current);
      queue.push(neighbor);
    }
  }

  const paths = new Map<string, string[]>();
  for (const xref of visited) {
    if (matchedXrefs.has(xref)) continue;
    const path: string[] = [];
    let node = xref;
    while (nextHopTowardsAnchor.has(node)) {
      node = nextHopTowardsAnchor.get(node)!;
      path.push(node);
    }
    paths.set(xref, path);
  }
  return paths;
}

/** Déduit, pour une personne du fichier sans correspondance, le lien de
 * parenté qui justifie son rattachement à l'arbre — à partir des familles
 * GEDCOM auxquelles elle appartient, en cherchant la première personne déjà
 * rapprochée (conjoint, enfant, parent ou fratrie) qu'on y trouve. Purement
 * illustratif : ne sert qu'à motiver l'ajout à l'écran, pas à calculer une
 * relation qui sera elle-même créée en base (voir `apply` pour ça, à partir
 * des familles GEDCOM directement). */
function buildNewPersonCandidate(
  person: GedcomPerson,
  parsed: GedcomParsed,
  matchedXrefs: Set<string>,
  existingDisplayByXref: Map<string, string>,
): NewPersonCandidate {
  const displayForm = createName({ givenNames: person.givenNames, surnameParts: person.surnameParts }).displayForm;
  const base = {
    tempId: person.xref,
    displayForm,
    datesLabel: datesLabelOf(person.birthDate, person.deathDate),
    gender: person.gender as Gender,
    included: true,
    details: detailsOf({
      givenNames: person.givenNames,
      surnameParts: person.surnameParts,
      gender: person.gender as Gender,
      birthDate: person.birthDate,
      birthPlace: person.birthPlace,
      deathDate: person.deathDate,
      deathPlace: person.deathPlace,
    }),
  };

  for (const familyXref of person.familySpouses) {
    const family = parsed.families.find((f) => f.xref === familyXref);
    if (!family) continue;
    const otherSpouseXref = family.husband === person.xref ? family.wife : family.husband;
    if (otherSpouseXref && matchedXrefs.has(otherSpouseXref)) {
      return { ...base, relationKind: "SPOUSE", relationNames: [existingDisplayByXref.get(otherSpouseXref)!] };
    }
    const matchedChildren = family.children.filter((c) => matchedXrefs.has(c));
    if (matchedChildren.length > 0) {
      return {
        ...base,
        relationKind: "PARENT",
        relationNames: matchedChildren.map((xref) => existingDisplayByXref.get(xref)!),
      };
    }
  }

  if (person.familyChild) {
    const family = parsed.families.find((f) => f.xref === person.familyChild);
    if (family) {
      const matchedParents = [family.husband, family.wife].filter(
        (xref): xref is string => Boolean(xref) && matchedXrefs.has(xref!),
      );
      if (matchedParents.length > 0) {
        return {
          ...base,
          relationKind: "CHILD",
          relationNames: matchedParents.map((xref) => existingDisplayByXref.get(xref)!),
        };
      }
      const matchedSiblings = family.children.filter((c) => c !== person.xref && matchedXrefs.has(c));
      if (matchedSiblings.length > 0) {
        return {
          ...base,
          relationKind: "SIBLING",
          relationNames: [existingDisplayByXref.get(matchedSiblings[0])!],
        };
      }
    }
  }

  return { ...base, relationKind: "UNKNOWN", relationNames: [] };
}


function nameTokens(names: string[]): string[] {
  return names.flatMap((n) => normalizeForSearch(n).split(/[\s,]+/)).filter(Boolean);
}

function sameFullBirthDate(a: DateValue | undefined, b: DateValue | undefined): boolean {
  return Boolean(a && b && a.day && b.day && a.year === b.year && a.month === b.month && a.day === b.day);
}

/**
 * Pour chaque nouvelle personne du fichier, liste les fiches existantes
 * auxquelles elle pourrait se rattacher : (1) enfants existants des parents
 * déjà rapprochés, (2) conjoint·es existant·es du conjoint rapproché,
 * (3) parents existants d'un enfant rapproché, (4) toute fiche partageant au
 * moins deux éléments de nom (ordre indifférent) avec des dates compatibles.
 * Les fiches déjà rapprochées à une autre personne du fichier restent
 * proposées : le fichier peut contenir lui-même un doublon (« James Charles
 * SWALE » et « Swale JAMES CHARLES »). « Fort » : date de naissance complète
 * identique, ou année de naissance à ≤ 2 ans avec un prénom commun.
 */
async function findExistingOptions(
  treeId: string,
  parsed: GedcomParsed,
  existing: ExistingPersonRecord[],
  matchedXrefs: Set<string>,
  winnerIdByXref: Map<string, string>,
): Promise<Map<string, ExistingOption[]>> {
  const relations = await prisma.relation.findMany({
    where: { treeId },
    select: { type: true, participations: { select: { personId: true, role: true } } },
  });
  const childrenByParent = new Map<string, Set<string>>();
  const parentsByChild = new Map<string, Set<string>>();
  const spousesByPerson = new Map<string, Set<string>>();
  const link = (map: Map<string, Set<string>>, from: string, to: string) => {
    const set = map.get(from) ?? new Set<string>();
    set.add(to);
    map.set(from, set);
  };
  for (const relation of relations) {
    const ids = relation.participations.map((p) => p.personId);
    if (relation.type === "UNION") {
      for (const a of ids) for (const b of ids) if (a !== b) link(spousesByPerson, a, b);
    } else if (relation.type === "PARENT_CHILD") {
      const parents = relation.participations.filter((p) => p.role === "PARENT").map((p) => p.personId);
      const children = relation.participations.filter((p) => p.role === "CHILD").map((p) => p.personId);
      for (const parent of parents) {
        for (const child of children) {
          link(childrenByParent, parent, child);
          link(parentsByChild, child, parent);
        }
      }
    }
  }

  const existingById = new Map(existing.map((p) => [p.id, p]));
  const nameOf = (id: string) => {
    const record = existingById.get(id);
    return record ? parseName(record.name).displayForm : "?";
  };
  const rank = { STRONG: 0, WEAK: 1 } as const;
  const result = new Map<string, ExistingOption[]>();

  for (const person of parsed.persons) {
    if (matchedXrefs.has(person.xref)) continue;

    const contexts = new Map<string, { kind: ExistingOption["contextKind"]; anchorId: string }>();
    const addContext = (ids: Iterable<string> | undefined, kind: ExistingOption["contextKind"], anchorId: string) => {
      for (const id of ids ?? []) if (id !== anchorId && !contexts.has(id)) contexts.set(id, { kind, anchorId });
    };

    const ownFamily = parsed.families.find((f) => f.xref === person.familyChild);
    for (const parentXref of [ownFamily?.husband, ownFamily?.wife]) {
      const parentId = parentXref ? winnerIdByXref.get(parentXref) : undefined;
      if (parentId) addContext(childrenByParent.get(parentId), "SIBLING", parentId);
    }
    for (const familyXref of person.familySpouses) {
      const family = parsed.families.find((f) => f.xref === familyXref);
      if (!family) continue;
      const otherXref = family.husband === person.xref ? family.wife : family.husband;
      const otherId = otherXref ? winnerIdByXref.get(otherXref) : undefined;
      if (otherId) addContext(spousesByPerson.get(otherId), "SPOUSE", otherId);
      for (const childXref of family.children) {
        const childId = winnerIdByXref.get(childXref);
        if (childId) addContext(parentsByChild.get(childId), "PARENT", childId);
      }
    }

    const importedGiven = nameTokens(person.givenNames);
    const importedAll = [...importedGiven, ...nameTokens(person.surnameParts)];
    const options: (ExistingOption & { score: number })[] = [];

    for (const record of existing) {
      if (record.gender !== "UNKNOWN" && person.gender !== "UNKNOWN" && record.gender !== person.gender) continue;
      const name = parseName(record.name);
      const existingGiven = nameTokens(name.givenNames);
      const existingAll = [...existingGiven, ...nameTokens(name.surnameParts)];
      const sharedGiven = importedGiven.filter((t) => existingGiven.includes(t)).length;
      const sharedAll = new Set(importedAll.filter((t) => existingAll.includes(t))).size;
      const { birthDate, deathDate } = extractBirthDeath(record);
      const distance = yearDistance(person, record);
      const context = contexts.get(record.id);
      const fullBirth = sameFullBirthDate(person.birthDate, birthDate);

      let kind: ExistingOption["contextKind"] = "SIMILAR";
      if (context) {
        kind = context.kind;
      } else if (sharedAll < 2 || (distance !== undefined && distance > MATCH_YEAR_TOLERANCE)) {
        continue;
      }
      const strong =
        (fullBirth && sharedAll >= 2) ||
        (sharedGiven > 0 && distance !== undefined && distance <= 2 && (kind !== "SIMILAR" || sharedAll >= 2));
      const yearScore = distance === undefined ? 0 : distance <= 2 ? 2 : distance <= 10 ? 1 : -3;
      const sameDeathYear = deathDate && person.deathDate && deathDate.year === person.deathDate.year;
      options.push({
        personId: record.id,
        slug: record.slug,
        displayForm: name.displayForm,
        datesLabel: datesLabelOf(birthDate, deathDate),
        contextKind: kind,
        ...(context ? { anchorName: nameOf(context.anchorId) } : {}),
        strength: strong ? "STRONG" : "WEAK",
        ...diffFields(
          {
            givenNames: name.givenNames,
            surnameParts: name.surnameParts,
            gender: record.gender as Gender,
            birthDate,
            birthPlace: extractBirthDeath(record).birthPlace,
            deathDate,
            deathPlace: extractBirthDeath(record).deathPlace,
          },
          {
            givenNames: person.givenNames,
            surnameParts: person.surnameParts,
            gender: person.gender as Gender,
            birthDate: person.birthDate,
            birthPlace: person.birthPlace,
            deathDate: person.deathDate,
            deathPlace: person.deathPlace,
          },
        ),
        score: sharedGiven * 3 + sharedAll * 2 + yearScore + (fullBirth ? 5 : 0) + (sameDeathYear ? 1 : 0),
      });
    }

    options.sort((a, b) => rank[a.strength] - rank[b.strength] || b.score - a.score);
    if (options.length > 0) {
      result.set(
        person.xref,
        options.slice(0, 10).map((option) => ({
          personId: option.personId,
          slug: option.slug,
          displayForm: option.displayForm,
          datesLabel: option.datesLabel,
          contextKind: option.contextKind,
          anchorName: option.anchorName,
          strength: option.strength,
          fields: option.fields,
          identicalFieldKeys: option.identicalFieldKeys,
        })),
      );
    }
  }
  return result;
}
