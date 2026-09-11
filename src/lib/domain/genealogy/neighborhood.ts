// Détection de « frontière » pour le chargement borné de l'arbre
// généalogique (itération 15) : à partir d'un ensemble de personnes chargées
// et des relations parent-enfant les concernant, détermine quelles
// personnes ont des parents ou des enfants qui existent mais n'ont pas été
// chargés. Sert à afficher l'icône d'extension sur les blocs en bordure.
//
// Fonction pure : ne dépend pas de Prisma, testable sans base de données.
// L'orchestration (requêtes par paliers de génération) vit dans
// `fetch-neighborhood.ts`.

import { RELATION_ROLES, RELATION_TYPES } from "@/lib/domain/relations/relation";
import type { GenealogyRelation } from "./tree";

export type BoundaryFlags = {
  hasMoreAncestors: boolean;
  hasMoreDescendants: boolean;
};

/**
 * Pour chaque personne incluse, indique si une relation PARENT_CHILD la
 * concernant référence un parent ou un enfant absent de l'ensemble inclus
 * (donc non chargé). Chaque personne incluse reçoit une entrée (false/false
 * par défaut si aucune relation ne la concerne ou si tout est déjà chargé).
 */
export function computeBoundaryFlags(
  includedPersonIds: Iterable<string>,
  relations: GenealogyRelation[],
): Map<string, BoundaryFlags> {
  const included = new Set(includedPersonIds);
  const flags = new Map<string, BoundaryFlags>();

  const ensure = (id: string): BoundaryFlags => {
    let entry = flags.get(id);
    if (!entry) {
      entry = { hasMoreAncestors: false, hasMoreDescendants: false };
      flags.set(id, entry);
    }
    return entry;
  };

  for (const id of included) ensure(id);

  for (const relation of relations) {
    if (relation.type !== RELATION_TYPES.PARENT_CHILD) continue;
    const parents = relation.participations.filter(
      (p) => p.role === RELATION_ROLES.PARENT,
    );
    const children = relation.participations.filter(
      (p) => p.role === RELATION_ROLES.CHILD,
    );
    const allParentsIncluded = parents.every((p) => included.has(p.personId));
    const allChildrenIncluded = children.every((p) => included.has(p.personId));

    if (!allParentsIncluded) {
      for (const child of children) {
        if (included.has(child.personId)) {
          ensure(child.personId).hasMoreAncestors = true;
        }
      }
    }
    if (!allChildrenIncluded) {
      for (const parent of parents) {
        if (included.has(parent.personId)) {
          ensure(parent.personId).hasMoreDescendants = true;
        }
      }
    }
  }

  return flags;
}

export function boundaryFlagsToRecord(
  flags: Map<string, BoundaryFlags>,
): Record<string, BoundaryFlags> {
  return Object.fromEntries(flags);
}
