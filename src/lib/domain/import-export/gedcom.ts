// Pipeline import/export (voir plan.md §12).
// GEDCOM 5.5 minimal : INDI (personnes), FAM (unions), liens FAMC/FAMS.
// L'import produit des doublons proposés, jamais fusionnés.

import type { DateValue } from "@/lib/domain/dates/date";
import { EVENT_TYPES } from "@/lib/domain/events/event";

/** Un fait secondaire (autre que naissance/décès, qui restent des champs
 * dédiés sur `GedcomPerson` pour compatibilité) : résidence, profession,
 * inhumation, événement personnalisé (BURI/OCCU/RESI/EVEN GEDCOM), ou union/
 * divorce au niveau d'une famille (MARR/DIV). */
export type GedcomFact = {
  type: string;
  title?: string;
  date?: DateValue;
  place?: string;
  note?: string;
  /** Âge de la personne au moment du fait (GEDCOM AGE, ex. « 72 », « 72y »,
   * texte libre non normalisé) — conservé tel quel dans la description de
   * l'événement plutôt que perdu. */
  age?: string;
  citations: GedcomCitation[];
};

/** Un enregistrement SOUR de premier niveau (la source elle-même : titre,
 * auteur/soumetteur, description) — distinct d'une citation, qui est le
 * renvoi vers cette source depuis une personne ou une famille. */
export type GedcomSource = {
  xref: string;
  title?: string;
  author?: string;
  text?: string;
  publication?: string;
};

/** Un renvoi (`SOUR @Sn@`) vers un enregistrement `GedcomSource`, sur une
 * personne ou une famille. `page` est l'emplacement précis (GEDCOM PAGE),
 * `quality` la fiabilité déclarée par la source du fichier (GEDCOM QUAY,
 * 0 à 3). Les métadonnées propres au logiciel d'origine (ex. les indices de
 * rapprochement automatique « Smart Matching » de MyHeritage) ne sont pas
 * modélisées : seules la localisation et la fiabilité sont conservées. */
export type GedcomCitation = {
  sourceXref: string;
  page?: string;
  quality?: number;
};

export type GedcomPerson = {
  xref: string;
  givenNames: string[];
  surnameParts: string[];
  gender: "MALE" | "FEMALE" | "UNKNOWN";
  birthDate?: DateValue;
  birthPlace?: string;
  birthCitations: GedcomCitation[];
  deathDate?: DateValue;
  deathPlace?: string;
  deathCause?: string;
  deathAge?: string;
  deathCitations: GedcomCitation[];
  facts: GedcomFact[];
  citations: GedcomCitation[];
  familySpouses: string[];
  familyChild: string;
};

export type GedcomFamily = {
  xref: string;
  husband?: string;
  wife?: string;
  children: string[];
  facts: GedcomFact[];
  citations: GedcomCitation[];
};

/** Un élément du fichier GEDCOM rencontré mais non importé (structure trop
 * spécifique à un logiciel, ou hors du modèle actuel : médias, coordonnées,
 * enregistrements SUBM/HEAD…). `context` situe l'élément (type
 * d'enregistrement ou de fait parent), `count` le nombre d'occurrences. */
export type GedcomUnhandled = {
  context: string;
  tag: string;
  count: number;
  example?: string;
};

export type GedcomParsed = {
  persons: GedcomPerson[];
  families: GedcomFamily[];
  sources: GedcomSource[];
  unhandled: GedcomUnhandled[];
};

const XREF_RE = /^@([A-Za-z0-9_]+)@$/;
const YEAR_RE = /(\d{4})/;

const GEDCOM_MONTHS: Record<string, number> = {
  JAN: 1,
  FEB: 2,
  MAR: 3,
  APR: 4,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AUG: 8,
  SEP: 9,
  OCT: 10,
  NOV: 11,
  DEC: 12,
};

/**
 * Parse une valeur DATE GEDCOM (« 8 MAR 1884 », « MAR 1884 », « 1884 »,
 * avec ou sans qualificatif ABT/EST/CAL/BEF/AFT/BET…AND…) en date partielle.
 * Les qualificatifs eux-mêmes (approximation, intervalle) ne sont pas
 * modélisés par `DateValue` : on retient la date la plus proche du sens du
 * texte, plutôt que de tout perdre en ne gardant que l'année (comportement
 * précédent).
 */
function parseGedcomDate(value: string): DateValue | undefined {
  let v = value.trim().toUpperCase();
  if (!v) return undefined;

  v = v.replace(/^(ABT|EST|CAL|BEF|AFT|FROM|TO)\.?\s+/, "");
  if (v.startsWith("BET")) {
    v = v.replace(/^BET\.?\s+/, "").split(/\s+AND\s+/)[0];
  }

  const m = /^(?:(\d{1,2})\s+)?(?:([A-Z]{3,4})\s+)?(\d{1,4})$/.exec(v);
  if (!m) {
    const y = YEAR_RE.exec(v);
    return y ? { year: parseInt(y[1], 10) } : undefined;
  }
  const [, dayStr, monStr, yearStr] = m;
  const year = parseInt(yearStr, 10);
  if (!Number.isInteger(year)) return undefined;

  const month = monStr ? GEDCOM_MONTHS[monStr] : undefined;
  const day = dayStr && month ? parseInt(dayStr, 10) : undefined;

  return {
    year,
    ...(month ? { month } : {}),
    ...(day ? { day } : {}),
  };
}

// Faits GEDCOM au niveau d'une personne, au-delà de BIRT/DEAT (déjà modélisés
// à part), que l'on convertit en `GedcomFact` plutôt que de les perdre.
const PERSON_FACT_TAGS: Record<string, string> = {
  BURI: EVENT_TYPES.BURIAL,
  OCCU: EVENT_TYPES.OCCUPATION,
  RESI: EVENT_TYPES.RESIDENCE,
  EVEN: EVENT_TYPES.CUSTOM_EVENT,
  CHR: EVENT_TYPES.BAPTISM,
  // BAPM (baptême, à tout âge) est distingué de CHR (baptême d'enfant) —
  // certains fichiers ont les deux comme faits séparés pour une même
  // personne, une seule étiquette générique « Baptême » les confondrait.
  BAPM: EVENT_TYPES.ADULT_BAPTISM,
  RELI: EVENT_TYPES.RELIGION,
  WILL: EVENT_TYPES.WILL,
  CENS: EVENT_TYPES.CENSUS,
  NATU: EVENT_TYPES.NATURALIZATION,
};

// Faits GEDCOM au niveau d'une famille (union) : mariage, divorce, annulation,
// contrat de mariage, ou événement personnalisé (EVEN, ex. « Separation ») —
// même traitement que EVEN au niveau d'une personne : le sous-tag TYPE
// devient le titre.
const FAMILY_FACT_TAGS: Record<string, string> = {
  MARR: EVENT_TYPES.MARRIAGE,
  DIV: EVENT_TYPES.DIVORCE,
  EVEN: EVENT_TYPES.CUSTOM_EVENT,
  ANUL: EVENT_TYPES.ANNULMENT,
  MARC: EVENT_TYPES.MARRIAGE_CONTRACT,
};

// Tags de pure traçabilité (identifiants internes du logiciel source,
// horodatage/heure de dernière modification, indicateur d'exclusion des
// rapports imprimés de Legacy Family Tree) : ignorés silencieusement, jamais
// signalés comme non gérés puisqu'ils ne portent aucune information
// généalogique.
// _TYPE (catégorie interne, ex. « Collection ») et _MEDI (code de type de
// média MyHeritage) : métadonnées de catalogage du logiciel source sur un
// enregistrement SOUR, sans équivalent ni valeur généalogique propre.
const BOOKKEEPING_TAGS = new Set([
  "RIN",
  "_UID",
  "_UPD",
  "CHAN",
  "_PPEXCLUDE",
  "TIME",
  "_TYPE",
  "_MEDI",
]);

/**
 * Parse un fichier GEDCOM 5.5 en un modèle simple. Les structures que le
 * modèle ne sait pas représenter (médias, coordonnées de contact,
 * enregistrements SUBM…) ne sont pas perdues silencieusement : chaque tag
 * rencontré hors de ce que l'on sait importer est comptabilisé dans
 * `unhandled`, pour que l'appelant puisse le signaler à l'utilisateur.
 */
export function parseGedcom(content: string): GedcomParsed {
  const lines = content.split(/\r?\n/);
  const persons: GedcomPerson[] = [];
  const families: GedcomFamily[] = [];
  const sources: GedcomSource[] = [];
  const unhandledByKey = new Map<string, GedcomUnhandled>();

  function reportUnhandled(context: string, tag: string, example?: string) {
    if (BOOKKEEPING_TAGS.has(tag)) return;
    const key = `${context}::${tag}`;
    const existing = unhandledByKey.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      unhandledByKey.set(key, { context, tag, count: 1, ...(example ? { example } : {}) });
    }
  }

  let current: GedcomPerson | null = null;
  let currentFamily: GedcomFamily | null = null;
  let currentSource: GedcomSource | null = null;
  // Bloc de fait en cours : soit BIRT/DEAT (traités à part, dans les champs
  // dédiés de `GedcomPerson`), soit un `GedcomFact` (BURI/OCCU/RESI/EVEN sur
  // une personne, MARR/DIV sur une famille) dont les lignes de niveau 2
  // (DATE, PLAC, TYPE, NOTE…) complètent l'entrée tant qu'un nouveau tag de
  // niveau 1 n'est pas lu.
  let dateSection: "birth" | "death" | null = null;
  let currentFact: GedcomFact | null = null;
  // Citation en cours (`SOUR @Sn@` sur une personne ou une famille) : mêmes
  // règles de portée que `currentFact` ci-dessus.
  let currentCitation: GedcomCitation | null = null;
  // Citation imbriquée dans un fait (`SOUR @Sn@` en dessous de BIRT/DEAT/
  // MARR/…, plutôt que directement sous la personne/famille) : portée d'une
  // seule ligne de niveau 2 — réinitialisée à chaque nouvelle ligne de ce
  // niveau, pour que seules ses propres sous-lignes (PAGE, QUAY, niveau 3)
  // s'y rattachent.
  let currentNestedCitation: GedcomCitation | null = null;
  // Fait dont la ligne de niveau 2 qu'on vient de lire est un `ADDR`
  // (adresse structurée : ADR1/ADR2/CITY/STAE/POST/CTRY) : les lignes de
  // niveau 3 suivantes complètent son lieu tant qu'un nouveau tag de niveau 2
  // n'est pas lu. Mêmes règles de portée que `currentNestedCitation`.
  let currentAddressFact: GedcomFact | null = null;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    const parts = line.split(/\s+/);
    const level = parseInt(parts[0], 10);
    if (Number.isNaN(level)) continue;

    if (level === 0) {
      current = null;
      currentFamily = null;
      currentSource = null;
      dateSection = null;
      currentFact = null;
      currentCitation = null;
      currentNestedCitation = null;
      currentAddressFact = null;

      if (XREF_RE.test(parts[1] ?? "")) {
        const tag = parts[2] ?? "";
        if (tag === "INDI") {
          current = {
            xref: XREF_RE.exec(parts[1])![1],
            givenNames: [],
            surnameParts: [],
            gender: "UNKNOWN",
            birthCitations: [],
            deathCitations: [],
            facts: [],
            citations: [],
            familySpouses: [],
            familyChild: "",
          };
          persons.push(current);
        } else if (tag === "FAM") {
          currentFamily = { xref: XREF_RE.exec(parts[1])![1], children: [], facts: [], citations: [] };
          families.push(currentFamily);
        } else if (tag === "SOUR") {
          currentSource = { xref: XREF_RE.exec(parts[1])![1] };
          sources.push(currentSource);
        } else {
          // Enregistrement de premier niveau qu'on ne sait pas importer
          // (OBJE, REPO…) : signalé une seule fois, son sous-arbre n'est
          // pas descendu plus finement.
          reportUnhandled("0", tag || "?");
        }
      } else {
        const tag = parts[1] ?? "";
        // HEAD/TRLR : enveloppe du fichier, pas une donnée. _EVENT_DEFN
        // (Legacy Family Tree) : définition d'un type de fait personnalisé
        // (libellé, phrases-type) — un gabarit utilisé par le logiciel, pas
        // un fait sur une personne ; le fait lui-même reste un simple `EVEN`
        // sur la personne, déjà importé comme événement personnalisé.
        if (tag !== "HEAD" && tag !== "TRLR" && tag !== "_EVENT_DEFN") {
          reportUnhandled("0", tag || "?");
        }
      }
      continue;
    }

    const tag = parts[1] ?? "";
    const value = parts.slice(2).join(" ").trim();

    if (currentSource) {
      if (level === 1) {
        if (tag === "TITL" && value) currentSource.title = value;
        else if (tag === "AUTH" && value) currentSource.author = value;
        else if (tag === "TEXT" && value) currentSource.text = value;
        else if (tag === "PUBL" && value) currentSource.publication = value;
        else if (!BOOKKEEPING_TAGS.has(tag)) reportUnhandled("SOUR", tag, value || undefined);
      }
      continue;
    }

    if (current) {
      if (level === 1) {
        dateSection = null;
        currentFact = null;
        currentCitation = null;
        currentNestedCitation = null;
        currentAddressFact = null;
        if (tag === "NAME") {
          // GEDCOM : "Prénom /NOM/"
          const m = /^(.*?)\s*\/(.*?)\/\s*$/.exec(value);
          if (m) {
            current.givenNames = m[1].trim() ? m[1].trim().split(/\s+/) : [];
            current.surnameParts = m[2].trim() ? m[2].trim().split(/\s+/) : [];
          } else {
            current.givenNames = value ? value.split(/\s+/) : [];
          }
        } else if (tag === "SEX") {
          if (value === "M") current.gender = "MALE";
          else if (value === "F") current.gender = "FEMALE";
        } else if (tag === "BIRT") {
          dateSection = "birth";
        } else if (tag === "DEAT") {
          dateSection = "death";
        } else if (tag === "FAMS") {
          const xref = XREF_RE.exec(value);
          if (xref) current.familySpouses.push(xref[1]);
        } else if (tag === "FAMC") {
          const xref = XREF_RE.exec(value);
          if (xref) current.familyChild = xref[1];
        } else if (tag in PERSON_FACT_TAGS) {
          currentFact = { type: PERSON_FACT_TAGS[tag], citations: [], ...(value ? { title: value } : {}) };
          current.facts.push(currentFact);
        } else if (tag === "SOUR") {
          const xref = XREF_RE.exec(value);
          if (xref) {
            currentCitation = { sourceXref: xref[1] };
            current.citations.push(currentCitation);
          }
        } else if (tag === "NOTE" && value && !XREF_RE.test(value)) {
          // Note libre de premier niveau (biographie, remarque…) : sans
          // équivalent dédié dans le modèle Person, importée comme un
          // événement « Autre » porteur de ce texte plutôt que perdue.
          current.facts.push({ type: EVENT_TYPES.OTHER, note: value, citations: [] });
        } else if (!BOOKKEEPING_TAGS.has(tag)) {
          reportUnhandled("INDI", tag, value || undefined);
        }
      } else if (level === 2) {
        currentNestedCitation = null;
      currentAddressFact = null;
        if (dateSection) {
          if (tag === "DATE") {
            const date = parseGedcomDate(value);
            if (date) {
              if (dateSection === "birth") current.birthDate = date;
              else current.deathDate = date;
            }
          } else if (tag === "PLAC" && value) {
            if (dateSection === "birth") current.birthPlace = value;
            else current.deathPlace = value;
          } else if (tag === "CAUS" && value && dateSection === "death") {
            current.deathCause = value;
          } else if (tag === "AGE" && value && dateSection === "death") {
            current.deathAge = value;
          } else if (tag === "SOUR") {
            const xref = XREF_RE.exec(value);
            if (xref) {
              const citation: GedcomCitation = { sourceXref: xref[1] };
              (dateSection === "birth" ? current.birthCitations : current.deathCitations).push(citation);
              currentNestedCitation = citation;
            }
          } else if (!BOOKKEEPING_TAGS.has(tag)) {
            reportUnhandled(dateSection === "birth" ? "BIRT" : "DEAT", tag, value || undefined);
          }
        } else if (currentFact) {
          const result = applyFactField(currentFact, tag, value, reportUnhandled);
          if (result === "ADDRESS") currentAddressFact = currentFact;
          else currentNestedCitation = result ?? null;
        } else if (currentCitation) {
          applyCitationField(currentCitation, tag, value);
        }
      } else if (level === 3 && currentNestedCitation) {
        applyCitationField(currentNestedCitation, tag, value);
      } else if (level === 3 && currentAddressFact) {
        applyAddressField(currentAddressFact, tag, value);
      }
    } else if (currentFamily) {
      if (level === 1) {
        currentFact = null;
        currentCitation = null;
        currentNestedCitation = null;
        currentAddressFact = null;
        if (tag === "HUSB") {
          const xref = XREF_RE.exec(value);
          if (xref) currentFamily.husband = xref[1];
        } else if (tag === "WIFE") {
          const xref = XREF_RE.exec(value);
          if (xref) currentFamily.wife = xref[1];
        } else if (tag === "CHIL") {
          const xref = XREF_RE.exec(value);
          if (xref) currentFamily.children.push(xref[1]);
        } else if (tag in FAMILY_FACT_TAGS) {
          currentFact = { type: FAMILY_FACT_TAGS[tag], citations: [] };
          currentFamily.facts.push(currentFact);
        } else if (tag === "SOUR") {
          const xref = XREF_RE.exec(value);
          if (xref) {
            currentCitation = { sourceXref: xref[1] };
            currentFamily.citations.push(currentCitation);
          }
        } else if (!BOOKKEEPING_TAGS.has(tag)) {
          reportUnhandled("FAM", tag, value || undefined);
        }
      } else if (level === 2) {
        currentNestedCitation = null;
        currentAddressFact = null;
        if (currentFact) {
          const result = applyFactField(currentFact, tag, value, reportUnhandled);
          if (result === "ADDRESS") currentAddressFact = currentFact;
          else currentNestedCitation = result ?? null;
        } else if (currentCitation) {
          applyCitationField(currentCitation, tag, value);
        }
      } else if (level === 3 && currentNestedCitation) {
        applyCitationField(currentNestedCitation, tag, value);
      } else if (level === 3 && currentAddressFact) {
        applyAddressField(currentAddressFact, tag, value);
      }
    }
  }

  for (const person of persons) {
    person.facts = person.facts.filter((fact) => !isIgnoredCustomFact(fact));
  }
  for (const family of families) {
    family.facts = family.facts.filter((fact) => !isIgnoredCustomFact(fact));
  }

  return {
    persons,
    families,
    sources,
    unhandled: [...unhandledByKey.values()].sort((a, b) => b.count - a.count),
  };
}

/** Titres de fait `EVEN`/`TYPE` internes à MyHeritage : des métadonnées de
 * rapprochement automatique propres à l'export (ex. « partenaires liés »),
 * sans valeur généalogique ni équivalent dans notre modèle — jamais
 * importées comme fait visible, même logique que `applyCitationField`
 * ci-dessous pour les sous-tags de citation MyHeritage. Signalé par un
 * utilisateur voyant « MYHERITAGE:REL_PARTNERS » apparaître dans la
 * chronologie d'une personne après import. */
const IGNORED_CUSTOM_FACT_TITLES = new Set<string>(["MYHERITAGE:REL_PARTNERS"]);

function isIgnoredCustomFact(fact: GedcomFact): boolean {
  return (
    fact.type === EVENT_TYPES.CUSTOM_EVENT &&
    fact.title !== undefined &&
    IGNORED_CUSTOM_FACT_TITLES.has(fact.title)
  );
}

/** Applique un sous-tag de niveau 2 à un fait en cours. Retourne la citation
 * imbriquée qu'elle vient de créer (tag SOUR), pour que l'appelant puisse la
 * suivre comme portée des lignes de niveau 3 suivantes (PAGE, QUAY) — sinon
 * `undefined`. */
function applyFactField(
  fact: GedcomFact,
  tag: string,
  value: string,
  reportUnhandled: (context: string, tag: string, example?: string) => void,
): GedcomCitation | "ADDRESS" | undefined {
  if (tag === "DATE") {
    const date = parseGedcomDate(value);
    if (date) fact.date = date;
  } else if (tag === "PLAC" && value) {
    fact.place = value;
  } else if (tag === "TYPE" && value) {
    fact.title = value;
  } else if (tag === "AGE" && value) {
    fact.age = value;
  } else if (tag === "NOTE" && value) {
    // Une note peut être un pointeur vers un enregistrement NOTE partagé
    // (`NOTE @Nxx@`) plutôt que du texte inline : on ne sait pas le
    // résoudre, donc on ne stocke pas le pointeur brut comme s'il s'agissait
    // du texte (ni ne le signale : NOTE reste un sous-tag géré).
    if (!XREF_RE.test(value)) fact.note = value;
  } else if (tag === "SOUR") {
    const xref = XREF_RE.exec(value);
    if (xref) {
      const citation: GedcomCitation = { sourceXref: xref[1] };
      fact.citations.push(citation);
      return citation;
    }
  } else if (tag === "ADDR") {
    // Adresse structurée (ADR1/ADR2/CITY/STAE/POST/CTRY, niveau 3) plutôt
    // que le lieu en texte libre (PLAC) : on la fait tout de même atterrir
    // dans `place`, en la complétant au fil des sous-lignes (voir
    // `applyAddressField`) — sans écraser un PLAC déjà connu.
    if (value && !fact.place) fact.place = value;
    return "ADDRESS";
  } else if (!BOOKKEEPING_TAGS.has(tag)) {
    reportUnhandled(fact.type, tag, value || undefined);
  }
  return undefined;
}

/** Complète le lieu d'un fait à partir des sous-lignes d'un `ADDR` structuré
 * (ADR1/ADR2/ADR3/CITY/STAE/POST/CTRY) : chaque partie non vide est ajoutée
 * au texte de lieu déjà accumulé. Les autres sous-tags d'ADDR (peu courants)
 * sont ignorés sans être signalés — ADDR reste un sous-tag géré. */
function applyAddressField(fact: GedcomFact, tag: string, value: string): void {
  if (!value) return;
  if (["ADR1", "ADR2", "ADR3", "CITY", "STAE", "POST", "CTRY"].includes(tag)) {
    fact.place = fact.place ? `${fact.place}, ${value}` : value;
  }
}

/**
 * Complète une citation à partir de ses sous-tags GEDCOM : PAGE (emplacement
 * précis) et QUAY (fiabilité, 0-3). Les autres sous-tags qu'on peut y
 * trouver (EVEN, DATA, ROLE…) décrivent, pour les exports MyHeritage, le
 * mécanisme de rapprochement automatique ayant produit la citation — sans
 * équivalent dans notre modèle Source/Citation/Assertion, et sans valeur
 * généalogique propre : ignorés sans être signalés comme non gérés, pour ne
 * pas noyer le rapport d'un bruit par citation (il y en a potentiellement
 * des dizaines).
 */
function applyCitationField(citation: GedcomCitation, tag: string, value: string): void {
  if (tag === "PAGE" && value) {
    citation.page = value;
  } else if (tag === "QUAY") {
    const quality = parseInt(value, 10);
    if (Number.isInteger(quality) && quality >= 0 && quality <= 3) {
      citation.quality = quality;
    }
  }
}
