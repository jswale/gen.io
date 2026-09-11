// Conversion de la forêt généalogique vers le format attendu par
// `relatives-tree`/`react-family-tree` : contrairement à `layout.ts` et
// `dagre-layout.ts` (qui produisent des positions), cette bibliothèque attend
// un graphe relationnel complet par personne (parents/enfants/fratrie/
// conjoints) et calcule elle-même la mise en page — spécifiquement conçue
// pour des arbres généalogiques (gère nativement conjoints multiples,
// fratrie, remariages), contrairement à dagre (générique) ou family-chart
// (limité à l'ascendance/descendance d'une seule "main person").
import type { GenealogyFamily, GenealogyPerson } from "./tree";

export type RelativesTreeRelation = { id: string; type: "blood" | "married" };

export type RelativesTreeNode = {
  id: string;
  gender: "male" | "female";
  parents: RelativesTreeRelation[];
  children: RelativesTreeRelation[];
  siblings: RelativesTreeRelation[];
  spouses: RelativesTreeRelation[];
};

/** `relatives-tree` ne connaît que deux genres : un genre inconnu retombe
 * arbitrairement sur "male" (limitation documentée de la bibliothèque, pas
 * de notre conversion). */
function toGender(gender: string): "male" | "female" {
  return gender === "FEMALE" ? "female" : "male";
}

/**
 * Parcourt la forêt (déjà construite par `buildGenealogyForest`, garantie
 * sans doublon de famille) pour accumuler, par personne, ses relations
 * directes. Toute personne référencée (y compris un pivot "elsewhere", déjà
 * connu via sa propre famille visitée ailleurs dans le même parcours — voir
 * `dagre-layout.ts` pour le même invariant) doit exister comme nœud complet :
 * `relatives-tree` exige que chaque id référencé ait sa propre entrée.
 */
function collectRelations(forest: GenealogyFamily[]): {
  persons: Map<string, GenealogyPerson>;
  parentsOf: Map<string, Set<string>>;
  childrenOf: Map<string, Set<string>>;
  spousesOf: Map<string, Set<string>>;
} {
  const persons = new Map<string, GenealogyPerson>();
  const parentsOf = new Map<string, Set<string>>();
  const childrenOf = new Map<string, Set<string>>();
  const spousesOf = new Map<string, Set<string>>();
  const visited = new Set<string>();

  const ensure = (id: string): void => {
    if (!parentsOf.has(id)) parentsOf.set(id, new Set());
    if (!childrenOf.has(id)) childrenOf.set(id, new Set());
    if (!spousesOf.has(id)) spousesOf.set(id, new Set());
  };

  const visit = (family: GenealogyFamily): void => {
    if (visited.has(family.key)) return;
    visited.add(family.key);

    for (const adult of family.adults) {
      persons.set(adult.id, adult);
      ensure(adult.id);
    }
    if (family.adults.length === 2) {
      const [a, b] = family.adults;
      spousesOf.get(a.id)!.add(b.id);
      spousesOf.get(b.id)!.add(a.id);
    }

    for (const child of family.children) {
      if (child.kind === "elsewhere") {
        // Déjà connu (ensure() fait via sa propre famille, visitée avant
        // celle-ci — voir le commentaire de fonction) : seule l'arête de
        // filiation manque encore.
        for (const adult of family.adults) {
          parentsOf.get(child.person.id)?.add(adult.id);
          childrenOf.get(adult.id)!.add(child.person.id);
        }
        continue;
      }
      persons.set(child.person.id, child.person);
      ensure(child.person.id);
      for (const adult of family.adults) {
        parentsOf.get(child.person.id)!.add(adult.id);
        childrenOf.get(adult.id)!.add(child.person.id);
      }
      if (child.kind === "family") visit(child.family);
    }

    for (const ref of family.parents) visit(ref.family);
  };

  for (const family of forest) visit(family);
  return { persons, parentsOf, childrenOf, spousesOf };
}

/**
 * Convertit la forêt en nœuds `relatives-tree` plus l'id de la personne la
 * plus reliée (racine par défaut du rendu — la bibliothèque exige une
 * personne d'ancrage, tout son arbre n'est pas forcément affiché d'un coup).
 */
export function toRelativesTreeNodes(forest: GenealogyFamily[]): {
  nodes: RelativesTreeNode[];
  rootId: string | undefined;
} {
  const { persons, parentsOf, childrenOf, spousesOf } = collectRelations(forest);

  // Fratrie : partage d'au moins un parent (pas de distinction germain/demi
  // ici — "blood" pour tous, cohérent avec la limitation déjà connue de
  // family-chart sur ce point).
  const siblingsOf = new Map<string, Set<string>>();
  for (const id of persons.keys()) siblingsOf.set(id, new Set());
  for (const [childId, parentIds] of parentsOf) {
    for (const parentId of parentIds) {
      for (const otherChildId of childrenOf.get(parentId) ?? []) {
        if (otherChildId !== childId) siblingsOf.get(childId)?.add(otherChildId);
      }
    }
  }

  const nodes: RelativesTreeNode[] = [...persons.values()].map((person) => ({
    id: person.id,
    gender: toGender(person.gender),
    parents: [...(parentsOf.get(person.id) ?? [])].map((id) => ({ id, type: "blood" as const })),
    children: [...(childrenOf.get(person.id) ?? [])].map((id) => ({ id, type: "blood" as const })),
    siblings: [...(siblingsOf.get(person.id) ?? [])].map((id) => ({ id, type: "blood" as const })),
    spouses: [...(spousesOf.get(person.id) ?? [])].map((id) => ({ id, type: "married" as const })),
  }));

  let rootId: string | undefined;
  let bestScore = -1;
  for (const node of nodes) {
    const score =
      node.parents.length + node.children.length + node.spouses.length + node.siblings.length;
    if (score > bestScore) {
      bestScore = score;
      rootId = node.id;
    }
  }

  return { nodes, rootId };
}
