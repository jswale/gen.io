// Orchestration Prisma pour `computeKinshipLabel` (voir `kinship.ts`) : charge
// en une fois le graphe d'un arbre (liens parent → enfant, couples, genres et
// noms) pour calculer les liens de parenté — de sang comme par alliance —
// d'une ou plusieurs personnes par rapport à la personne source.
// Partagé par la fiche personne, l'aperçu de l'arbre et l'API `kinship`.

import { prisma } from "@/lib/db/prisma";
import { parseName } from "@/lib/domain/names/persist";
import { RELATION_ROLES, RELATION_TYPES } from "@/lib/domain/relations/relation";
import { computeKinshipLabel, type ParentChildEdge, type SpousePair } from "./kinship";

export type KinshipGraph = {
  edges: ParentChildEdge[];
  spousePairs: SpousePair[];
  genderOf: (personId: string) => string | undefined;
  nameOf: (personId: string) => string | undefined;
};

export async function loadKinshipGraph(treeId: string): Promise<KinshipGraph> {
  const [relations, persons] = await Promise.all([
    prisma.relation.findMany({
      where: {
        treeId,
        type: { in: [RELATION_TYPES.PARENT_CHILD, RELATION_TYPES.UNION] },
      },
      select: { type: true, participations: { select: { personId: true, role: true } } },
    }),
    prisma.person.findMany({
      where: { memberships: { some: { treeId } } },
      select: { id: true, gender: true, name: true },
    }),
  ]);

  const edges: ParentChildEdge[] = [];
  const spousePairs: SpousePair[] = [];
  for (const relation of relations) {
    if (relation.type === RELATION_TYPES.UNION) {
      const spouseIds = relation.participations
        .filter((p) => p.role === RELATION_ROLES.SPOUSE)
        .map((p) => p.personId);
      for (let i = 0; i < spouseIds.length; i += 1) {
        for (let j = i + 1; j < spouseIds.length; j += 1) {
          spousePairs.push([spouseIds[i], spouseIds[j]]);
        }
      }
      continue;
    }
    const parentIds = relation.participations
      .filter((p) => p.role === RELATION_ROLES.PARENT)
      .map((p) => p.personId);
    const childIds = relation.participations
      .filter((p) => p.role === RELATION_ROLES.CHILD)
      .map((p) => p.personId);
    for (const parentId of parentIds) {
      for (const childId of childIds) edges.push({ parentId, childId });
    }
  }

  const genderById = new Map(persons.map((p) => [p.id, p.gender]));
  const nameById = new Map<string, string>();
  const nameOf = (personId: string) => {
    if (!nameById.has(personId)) {
      const person = persons.find((p) => p.id === personId);
      if (!person) return undefined;
      nameById.set(personId, parseName(person.name).displayForm);
    }
    return nameById.get(personId);
  };

  return { edges, spousePairs, genderOf: (id) => genderById.get(id), nameOf };
}

/** Libellé de parenté de `targetPersonId` par rapport à `rootPersonId`. */
export function kinshipLabelFromGraph(
  graph: KinshipGraph,
  rootPersonId: string,
  targetPersonId: string,
): string | null {
  return computeKinshipLabel({ rootPersonId, targetPersonId, ...graph });
}
