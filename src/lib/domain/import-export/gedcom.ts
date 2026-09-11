// Pipeline import/export (voir plan.md §12).
// GEDCOM 5.5 minimal : INDI (personnes), FAM (unions), liens FAMC/FAMS.
// L'import produit des doublons proposés, jamais fusionnés.

export type GedcomPerson = {
  xref: string;
  givenNames: string[];
  surnameParts: string[];
  gender: "MALE" | "FEMALE" | "UNKNOWN";
  birthYear?: number;
  deathYear?: number;
  familySpouses: string[];
  familyChild: string;
};

export type GedcomFamily = {
  xref: string;
  husband?: string;
  wife?: string;
  children: string[];
};

export type GedcomParsed = {
  persons: GedcomPerson[];
  families: GedcomFamily[];
};

const XREF_RE = /^@([A-Za-z0-9_]+)@$/;
const YEAR_RE = /(\d{4})/;

/**
 * Parse un fichier GEDCOM 5.5 en un modèle simple. Les structures complexes
 * (notes multilignes, sources) sont ignorées ; les pertes de représentation
 * sont signalées par l'appelant via un rapport.
 */
export function parseGedcom(content: string): GedcomParsed {
  const lines = content.split(/\r?\n/);
  const persons: GedcomPerson[] = [];
  const families: GedcomFamily[] = [];
  let current: GedcomPerson | null = null;
  let currentFamily: GedcomFamily | null = null;
  let dateSection: "birth" | "death" | null = null;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    const parts = line.split(/\s+/);
    const level = parseInt(parts[0], 10);
    if (Number.isNaN(level)) continue;

    if (level === 0) {
      current = null;
      currentFamily = null;
      dateSection = null;

      if (XREF_RE.test(parts[1] ?? "")) {
        const tag = parts[2] ?? "";
        if (tag === "INDI") {
          current = {
            xref: XREF_RE.exec(parts[1])![1],
            givenNames: [],
            surnameParts: [],
            gender: "UNKNOWN",
            familySpouses: [],
            familyChild: "",
          };
          persons.push(current);
        } else if (tag === "FAM") {
          currentFamily = { xref: XREF_RE.exec(parts[1])![1], children: [] };
          families.push(currentFamily);
        }
      }
      continue;
    }

    const tag = parts[1] ?? "";
    const value = parts.slice(2).join(" ").trim();

    if (current) {
      if (level === 1) {
        dateSection = null;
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
        }
      } else if (level === 2 && tag === "DATE" && dateSection) {
        const m = YEAR_RE.exec(value);
        if (m) {
          const year = parseInt(m[1], 10);
          if (dateSection === "birth") current.birthYear = year;
          else current.deathYear = year;
        }
      }
    } else if (currentFamily && level === 1) {
      if (tag === "HUSB") {
        const xref = XREF_RE.exec(value);
        if (xref) currentFamily.husband = xref[1];
      } else if (tag === "WIFE") {
        const xref = XREF_RE.exec(value);
        if (xref) currentFamily.wife = xref[1];
      } else if (tag === "CHIL") {
        const xref = XREF_RE.exec(value);
        if (xref) currentFamily.children.push(xref[1]);
      }
    }
  }

  return { persons, families };
}