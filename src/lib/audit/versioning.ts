import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import {
  CHANGE_ACTIONS,
  type ChangeAction,
  type ObjectType,
} from "@/lib/domain/changes/change";

// Enregistre une modification dans l'historique d'un objet (provenance
// applicative). La restauration créera une nouvelle version, jamais une
// réécriture de l'historique.

export async function recordChange(
  entry: {
    treeId: string;
    objectType: ObjectType;
    objectId: string;
    action: ChangeAction;
    actor?: string;
    previousValue?: unknown;
    newValue?: unknown;
    reason?: string;
  },
  db: Prisma.TransactionClient | typeof prisma = prisma,
) {
  return db.change.create({
    data: {
      treeId: entry.treeId,
      objectType: entry.objectType,
      objectId: entry.objectId,
      action: entry.action,
      actor: entry.actor ?? "system",
      ...(entry.previousValue !== undefined
        ? { previousValue: entry.previousValue as never }
        : {}),
      ...(entry.newValue !== undefined
        ? { newValue: entry.newValue as never }
        : {}),
      ...(entry.reason ? { reason: entry.reason } : {}),
    },
  });
}

export { CHANGE_ACTIONS };