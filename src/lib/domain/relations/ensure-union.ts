import { prisma } from "@/lib/db/prisma";
import { RELATION_TYPES, RELATION_ROLES, RELATION_CERTAINTY } from "@/lib/domain/relations/relation";

/** Un fait de type mariage/fiançailles/séparation… implique que les deux
 * personnes forment (ou ont formé) un couple : on s'assure qu'une relation
 * UNION existe entre elles, sinon le conjoint n'apparaît nulle part dans
 * « Relations » alors que l'événement, lui, a bien été enregistré. Utilisé à
 * la création comme à la modification d'un fait. */
export async function ensureUnionRelation(treeId: string, personId: string, partnerId: string) {
  const candidates = await prisma.relation.findMany({
    where: {
      treeId,
      type: RELATION_TYPES.UNION,
      participations: { some: { personId } },
    },
    include: { participations: true },
  });
  const alreadyLinked = candidates.some((relation) =>
    relation.participations.some((p) => p.personId === partnerId),
  );
  if (alreadyLinked) return;

  await prisma.relation.create({
    data: {
      treeId,
      type: RELATION_TYPES.UNION,
      certainty: RELATION_CERTAINTY.HIGH,
      participations: {
        create: [
          { personId, role: RELATION_ROLES.SPOUSE, sequence: 1 },
          { personId: partnerId, role: RELATION_ROLES.SPOUSE, sequence: 2 },
        ],
      },
    },
  });
}
