// Conversion de la forêt généalogique (GenealogyFamily[]) vers le format de
// données attendu par la bibliothèque family-chart (https://github.com/donatso/family-chart) :
// un tableau de `{ id, data: { gender, ...champs personnalisés }, rels: { parents, spouses, children } }`.
// Les relations sont bidirectionnelles (un enfant déclare ses parents et ceux-ci
// déclarent l'enfant), ce que la bibliothèque recommande pour un rendu correct.
// La première entrée du tableau devient la "main person" de family-chart ; pickMainId
// choisit automatiquement la personne qui maximise le nombre d'ancêtres + descendants
// affichés dans le sous-arbre rendu par la bibliothèque.

import type { GenealogyFamily, GenealogyPerson } from "@/lib/domain/genealogy/tree";

export type FamilyChartRels = {
  parents: string[];
  spouses: string[];
  children: string[];
};

export type FamilyChartDatum = {
  id: string;
  data: { gender: "M" | "F"; [key: string]: unknown };
  rels: FamilyChartRels;
};

/** Convertit le sexe interne (MALE/FEMALE/…) au code attendu par family-chart ("M" | "F"). */
function chartGender(gender: string): "M" | "F" {
  return gender === "FEMALE" ? "F" : "M";
}

/** Ligne « années » de la carte (ex. « 1800 – 1870 »), comme dans l'arbre React Flow. */
function yearsOf(person: GenealogyPerson): string | undefined {
  if (person.birthYear === undefined && person.deathYear === undefined) {
    return undefined;
  }
  const birth = person.birthYear !== undefined ? String(person.birthYear) : "?";
  const death = person.deathYear !== undefined ? String(person.deathYear) : "?";
  return `${birth} – ${death}`;
}

// --- Main person selection ---------------------------------------------------
// family-chart n'affiche que les ancêtres de la "main person" (premier datum).
// Les ancêtres du conjoint ne sont jamais atteints.
// pickMainId choisit la personne qui maximise (descendants*3 + ancestors*1),
// pour que le sous-arbre rendu couvre le maximum de la famille.

function countAncestors(id: string, byId: Map<string, FamilyChartDatum>): number {
  const visited = new Set<string>();
  const stack = [id];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const parentId of byId.get(current)?.rels.parents ?? []) {
      if (!visited.has(parentId)) {
        visited.add(parentId);
        stack.push(parentId);
      }
    }
  }
  return visited.size;
}

function countDescendants(id: string, byId: Map<string, FamilyChartDatum>): number {
  const visited = new Set<string>();
  const stack = [id];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const childId of byId.get(current)?.rels.children ?? []) {
      if (!visited.has(childId)) {
        visited.add(childId);
        stack.push(childId);
      }
    }
  }
  return visited.size;
}

export function pickMainId(byId: Map<string, FamilyChartDatum>): string {
  if (byId.size === 0) return "";
  let bestScore = -1;
  let bestDescendants = -1;
  let bestId = "";
  for (const [id, d] of byId) {
    const ancestors = countAncestors(id, byId);
    const descendants = countDescendants(id, byId);
    const score = ancestors + descendants + d.rels.spouses.length;
    if (
      score > bestScore ||
      (score === bestScore && descendants > bestDescendants)
    ) {
      bestScore = score;
      bestDescendants = descendants;
      bestId = id;
    }
  }
  return bestId;
}

/**
 * Convertis de la forêt généalogique en données family-chart. La forêt est
 * parcourue récursivement (couples, enfants, familles de parents) ; chaque
 * famille n'est traitée qu'une fois (graphe en DAG). Les tableaux de relations
 * sont dédupliqués à la sortie.
 */
export function toFamilyChartData(forest: GenealogyFamily[]): FamilyChartDatum[] {
  const byId = new Map<string, FamilyChartDatum>();

  const ensure = (person: GenealogyPerson): FamilyChartDatum => {
    let datum = byId.get(person.id);
    if (!datum) {
      const years = yearsOf(person);
      datum = {
        id: person.id,
        data: {
          gender: chartGender(person.gender),
          "first name": person.givenNames?.join(" ") ?? person.displayForm,
          "last name": person.surnameParts?.join(" ") ?? "",
          ...(years !== undefined ? { years } : {}),
          slug: person.slug,
        },
        rels: { parents: [], spouses: [], children: [] },
      };
      byId.set(person.id, datum);
    }
    return datum;
  };

  const pushUnique = (list: string[], id: string) => {
    if (!list.includes(id)) list.push(id);
  };

  const visited = new Set<string>();
  const walk = (family: GenealogyFamily): void => {
    if (visited.has(family.key)) return;
    visited.add(family.key);

    const adults = family.adults.map((adult) => {
      ensure(adult);
      return adult;
    });

    // Époux : chaque adulte déclare les autres adultes de la même famille.
    for (let i = 0; i < adults.length; i += 1) {
      for (let j = i + 1; j < adults.length; j += 1) {
        pushUnique(byId.get(adults[i].id)!.rels.spouses, adults[j].id);
        pushUnique(byId.get(adults[j].id)!.rels.spouses, adults[i].id);
      }
    }

    // Familles de parents : chaque adulte est l'enfant de la famille référencée.
    for (const ref of family.parents) {
      ensure(ref.adult);
      for (const parent of ref.family.adults) {
        ensure(parent);
        pushUnique(byId.get(ref.adult.id)!.rels.parents, parent.id);
        pushUnique(byId.get(parent.id)!.rels.children, ref.adult.id);
      }
    }

    // Enfants : déclarés par les deux adultes, et les parents par l'enfant.
    for (const child of family.children) {
      ensure(child.person);
      for (const adult of adults) {
        pushUnique(byId.get(adult.id)!.rels.children, child.person.id);
        pushUnique(byId.get(child.person.id)!.rels.parents, adult.id);
      }
    }

    for (const child of family.children) {
      if (child.kind === "family") walk(child.family);
    }
    for (const ref of family.parents) walk(ref.family);
  };

  for (const family of forest) walk(family);

  if (byId.size === 0) return [];
  const mainId = pickMainId(byId);
  const mainDatum = byId.get(mainId)!;
  byId.delete(mainId);
  return [mainDatum, ...byId.values()];
}