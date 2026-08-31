import { describe, expect, it } from "vitest";
import {
  can,
  isTreeRole,
  PERMISSIONS,
  permissionsFor,
  TREE_ROLES,
} from "./permissions";

describe("matrice de permissions", () => {
  it("reconnaît les rôles", () => {
    expect(isTreeRole(TREE_ROLES.OWNER)).toBe(true);
    expect(isTreeRole(TREE_ROLES.READER)).toBe(true);
    expect(isTreeRole("SUPERUSER")).toBe(false);
  });

  it("READER voit mais ne modifie pas", () => {
    expect(can(TREE_ROLES.READER, PERMISSIONS.VIEW)).toBe(true);
    expect(can(TREE_ROLES.READER, PERMISSIONS.CREATE)).toBe(false);
    expect(can(TREE_ROLES.READER, PERMISSIONS.EDIT)).toBe(false);
    expect(can(TREE_ROLES.READER, PERMISSIONS.DELETE)).toBe(false);
    expect(can(TREE_ROLES.READER, PERMISSIONS.MANAGE_MEMBERS)).toBe(false);
  });

  it("CONTRIBUTOR crée, modifie et gère les sources, mais ne supprime pas", () => {
    expect(can(TREE_ROLES.CONTRIBUTOR, PERMISSIONS.VIEW)).toBe(true);
    expect(can(TREE_ROLES.CONTRIBUTOR, PERMISSIONS.CREATE)).toBe(true);
    expect(can(TREE_ROLES.CONTRIBUTOR, PERMISSIONS.EDIT)).toBe(true);
    expect(can(TREE_ROLES.CONTRIBUTOR, PERMISSIONS.MANAGE_SOURCES)).toBe(true);
    expect(can(TREE_ROLES.CONTRIBUTOR, PERMISSIONS.DELETE)).toBe(false);
    expect(can(TREE_ROLES.CONTRIBUTOR, PERMISSIONS.EXPORT)).toBe(false);
    expect(can(TREE_ROLES.CONTRIBUTOR, PERMISSIONS.MANAGE_MEMBERS)).toBe(false);
  });

  it("ADMIN gère les membres et supprime", () => {
    expect(can(TREE_ROLES.ADMIN, PERMISSIONS.DELETE)).toBe(true);
    expect(can(TREE_ROLES.ADMIN, PERMISSIONS.MANAGE_MEMBERS)).toBe(true);
    expect(can(TREE_ROLES.ADMIN, PERMISSIONS.EXPORT)).toBe(true);
  });

  it("OWNER possède toutes les permissions", () => {
    for (const permission of Object.values(PERMISSIONS)) {
      expect(can(TREE_ROLES.OWNER, permission)).toBe(true);
    }
  });

  it("expose les permissions d'un rôle triées", () => {
    expect(permissionsFor(TREE_ROLES.READER)).toEqual([PERMISSIONS.VIEW]);
  });
});