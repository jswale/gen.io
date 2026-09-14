// Numérotation Sosa-Stradonitz : identifie chaque ascendant direct d'une
// personne racine par un numéro unique — racine = 1, père = 2n, mère = 2n+1
// — calculée en DESCENDANT depuis la racine le long des relations
// PARENT_CHILD. Contrairement à `generations.ts` (qui numérote toutes les
// personnes de l'arbre par profondeur), seuls les ascendants directs de la
// racine reçoivent un numéro ici ; conjoints, fratrie et descendants en sont
// absents.

import { GENDERS } from "@/lib/domain/persons/gender";
import type { ParentChildEdge } from "./generations";

export type { ParentChildEdge };

/**
 * Numéro Sosa de chaque ascendant direct de `rootPersonId` (racine incluse,
 * numéro 1). Quand les deux parents d'une personne sont connus, le père
 * (`GENDERS.MALE`) reçoit toujours le numéro pair (2n) et la mère
 * (`GENDERS.FEMALE`) le numéro impair (2n+1) ; un genre inconnu/non binaire,
 * ou un unique parent connu sans genre, comble l'emplacement restant (tri
 * par id pour rester déterministe d'un appel à l'autre). Une boucle de
 * données aberrante (parent qui redescend vers un de ses propres
 * ascendants) est interrompue par la garde anti-cycle, comme
 * `buildGenealogyForest`.
 */
export function computeSosaNumbers(
  rootPersonId: string,
  edges: ParentChildEdge[],
  genderOf: (personId: string) => string | undefined,
): Map<string, number> {
  const parentsByChild = new Map<string, Set<string>>();
  for (const { parentId, childId } of edges) {
    let parents = parentsByChild.get(childId);
    if (!parents) {
      parents = new Set();
      parentsByChild.set(childId, parents);
    }
    parents.add(parentId);
  }

  const sosaById = new Map<string, number>();
  const visiting = new Set<string>();

  const assign = (personId: string, sosa: number): void => {
    if (sosaById.has(personId) || visiting.has(personId)) return;
    sosaById.set(personId, sosa);
    visiting.add(personId);

    let father: string | undefined;
    let mother: string | undefined;
    const unresolved: string[] = [];
    for (const parentId of parentsByChild.get(personId) ?? []) {
      const gender = genderOf(parentId);
      if (gender === GENDERS.MALE && father === undefined) father = parentId;
      else if (gender === GENDERS.FEMALE && mother === undefined) mother = parentId;
      else unresolved.push(parentId);
    }
    for (const parentId of unresolved.sort()) {
      if (father === undefined) father = parentId;
      else if (mother === undefined) mother = parentId;
    }

    if (father !== undefined) assign(father, sosa * 2);
    if (mother !== undefined) assign(mother, sosa * 2 + 1);

    visiting.delete(personId);
  };

  assign(rootPersonId, 1);
  return sosaById;
}
