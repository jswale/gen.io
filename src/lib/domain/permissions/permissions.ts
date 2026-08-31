// Matrice de permissions (voir plan.md §15). Rôles par arbre :
// OWNER > ADMIN > CONTRIBUTOR > READER. Toute règle est appliquée côté
// serveur ; l'UI ne fait qu'activer/désactiver.

export const TREE_ROLES = {
  OWNER: "OWNER",
  ADMIN: "ADMIN",
  CONTRIBUTOR: "CONTRIBUTOR",
  READER: "READER",
} as const;

export type TreeRole = (typeof TREE_ROLES)[keyof typeof TREE_ROLES];

export const PERMISSIONS = {
  VIEW: "view",
  CREATE: "create",
  EDIT: "edit",
  DELETE: "delete",
  EXPORT: "export",
  MANAGE_SOURCES: "manage_sources",
  MANAGE_MEMBERS: "manage_members",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

// Chaque rôle possède un ensemble de permissions. READER ne fait que voir.
const ROLE_PERMISSIONS: Record<TreeRole, Set<Permission>> = {
  [TREE_ROLES.OWNER]: new Set(Object.values(PERMISSIONS)),
  [TREE_ROLES.ADMIN]: new Set([
    PERMISSIONS.VIEW,
    PERMISSIONS.CREATE,
    PERMISSIONS.EDIT,
    PERMISSIONS.DELETE,
    PERMISSIONS.EXPORT,
    PERMISSIONS.MANAGE_SOURCES,
    PERMISSIONS.MANAGE_MEMBERS,
  ]),
  [TREE_ROLES.CONTRIBUTOR]: new Set([
    PERMISSIONS.VIEW,
    PERMISSIONS.CREATE,
    PERMISSIONS.EDIT,
    PERMISSIONS.MANAGE_SOURCES,
  ]),
  [TREE_ROLES.READER]: new Set([PERMISSIONS.VIEW]),
};

export function isTreeRole(value: unknown): value is TreeRole {
  return Object.values(TREE_ROLES).includes(value as TreeRole);
}

export function can(role: TreeRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

/** Les permissions d'un rôle, triées pour l'affichage. */
export function permissionsFor(role: TreeRole): Permission[] {
  return [...ROLE_PERMISSIONS[role]].sort();
}

/** Libellé humain d'une permission. */
export function permissionLabel(permission: Permission): string {
  switch (permission) {
    case PERMISSIONS.VIEW:
      return "Voir";
    case PERMISSIONS.CREATE:
      return "Créer";
    case PERMISSIONS.EDIT:
      return "Modifier";
    case PERMISSIONS.DELETE:
      return "Supprimer";
    case PERMISSIONS.EXPORT:
      return "Exporter";
    case PERMISSIONS.MANAGE_SOURCES:
      return "Gérer les sources";
    case PERMISSIONS.MANAGE_MEMBERS:
      return "Gérer les membres";
  }
}