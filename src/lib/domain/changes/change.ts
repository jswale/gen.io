// Provenance applicative et versionnement (voir plan.md §9).
// Chaque mutation d'un objet produit un Change ; la restauration crée une
// nouvelle version, jamais de réécriture de l'historique.

export const CHANGE_ACTIONS = {
  CREATE: "CREATE",
  UPDATE: "UPDATE",
  DELETE: "DELETE",
  RESTORE: "RESTORE",
  PURGE: "PURGE",
} as const;

export type ChangeAction = (typeof CHANGE_ACTIONS)[keyof typeof CHANGE_ACTIONS];

export const OBJECT_TYPES = {
  TREE: "TREE",
  PERSON: "PERSON",
  RELATION: "RELATION",
  EVENT: "EVENT",
  SOURCE: "SOURCE",
  ASSERTION: "ASSERTION",
} as const;

export type ObjectType = (typeof OBJECT_TYPES)[keyof typeof OBJECT_TYPES];

export const OBJECT_STATUS = {
  ACTIVE: "ACTIVE",
  DELETED: "DELETED",
  PURGED: "PURGED",
} as const;

export type ObjectStatus = (typeof OBJECT_STATUS)[keyof typeof OBJECT_STATUS];

export type ChangeRecord = {
  action: ChangeAction;
  objectType: ObjectType;
  objectId: string;
  actor?: string;
  previousValue?: unknown;
  newValue?: unknown;
  reason?: string;
};

export function isChangeAction(value: unknown): value is ChangeAction {
  return Object.values(CHANGE_ACTIONS).includes(value as ChangeAction);
}

export function isObjectStatus(value: unknown): value is ObjectStatus {
  return Object.values(OBJECT_STATUS).includes(value as ObjectStatus);
}