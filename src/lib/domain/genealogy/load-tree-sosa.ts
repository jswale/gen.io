// Orchestration Prisma pour `computeSosaNumbers` (voir `sosa.ts`) : charge
// toutes les relations PARENT_CHILD et les genres des personnes d'un arbre,
// pour calculer les numéros Sosa de tous ses ascendants directs à partir de
// sa personne centrale. Comme le discriminant visuel de l'arbre (itération
// 16k) et son badge sur la fiche personne (itération 16l), la personne
// centrale n'est pas seulement `Tree.rootPersonId` : sans souche définie,
// elle est résolue automatiquement comme la personne la plus reliée de
// l'arbre (voir `resolveGenealogyCenter`) — la numérotation Sosa doit rester
// cohérente avec cette même notion, sous peine de n'afficher aucun numéro
// alors que l'étoile « personne centrale » est déjà affichée quelque part.
// Sans aucune personne dans l'arbre, la numérotation Sosa n'a pas de sens :
// retourne une map vide.

import { prisma } from "@/lib/db/prisma";
import { RELATION_ROLES, RELATION_TYPES } from "@/lib/domain/relations/relation";
import { resolveGenealogyCenter } from "./fetch-neighborhood";
import { computeSosaNumbers, type ParentChildEdge } from "./sosa";

export async function loadTreeSosaNumbers(
  treeId: string,
  rootPersonId: string | null,
): Promise<Map<string, number>> {
  const centerId = await resolveGenealogyCenter(treeId, rootPersonId);
  if (!centerId) return new Map();

  const [parentChildRelations, persons] = await Promise.all([
    prisma.relation.findMany({
      where: { treeId, type: RELATION_TYPES.PARENT_CHILD },
      select: { participations: { select: { personId: true, role: true } } },
    }),
    prisma.person.findMany({
      where: { memberships: { some: { treeId } } },
      select: { id: true, gender: true },
    }),
  ]);

  const edges: ParentChildEdge[] = [];
  for (const relation of parentChildRelations) {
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
  return computeSosaNumbers(centerId, edges, (id) => genderById.get(id));
}
