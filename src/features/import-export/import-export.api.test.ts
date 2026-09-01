import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { POST as doImport } from "@/app/api/v1/import/route";
import { POST as rollback } from "@/app/api/v1/import/[id]/rollback/route";
import { GET as doExport } from "@/app/api/v1/export/route";
import {
  createTestTree,
  createTestUser,
} from "@/test/auth-helper";

let token = "";
let userId = "";

const GEDCOM = `0 HEAD
0 @I1@ INDI
1 NAME Jean /Martin/
1 BIRT
2 DATE 1800
0 @I2@ INDI
1 NAME Marie /Durand/
`;

function authed(url: string, body?: unknown): NextRequest {
  return new NextRequest(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `genio_session=${token}`,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe("API v1 — import / export", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
  });

  afterEach(async () => {
    await prisma.import.deleteMany();
    await prisma.change.deleteMany();
    await prisma.membership.deleteMany();
    await prisma.person.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  it("prévisualise un GEDCOM et propose les doublons", async () => {
    const tree = await createTestTree(userId);
    await prisma.person.create({
      data: {
        name: {
          givenNames: ["Jean"],
          surnameParts: ["Martin"],
          displayForm: "Jean Martin",
          normalized: "jean martin",
        },
        slug: `jean-martin-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });

    const response = await doImport(
      authed("http://localhost/api/v1/import", {
        treeId: tree.id,
        content: GEDCOM,
      }),
    );
    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      format: string;
      preview: { displayForm: string; duplicate?: unknown }[];
    };
    expect(body.format).toBe("GEDCOM");
    expect(body.preview).toHaveLength(2);
    // Jean Martin est un doublon proposé
    const jean = body.preview.find((p) => p.displayForm === "Jean Martin");
    expect(jean?.duplicate).toBeTruthy();
  });

  it("confirme l'import en créant les personnes manquantes", async () => {
    const tree = await createTestTree(userId);

    const response = await doImport(
      authed("http://localhost/api/v1/import", {
        treeId: tree.id,
        content: GEDCOM,
        confirm: true,
        sourceFile: "famille.ged",
      }),
    );
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      import: { id: string; created: number; skippedDuplicates: number };
    };
    expect(body.import.created).toBe(2);
    expect(body.import.skippedDuplicates).toBe(0);
    expect(await prisma.person.count()).toBe(2);
    expect(await prisma.import.count()).toBe(1);
  });

  it("annule (rollback) un import sans toucher aux données préexistantes", async () => {
    const tree = await createTestTree(userId);
    const existing = await prisma.person.create({
      data: {
        name: {
          givenNames: ["Existante"],
          surnameParts: ["Pré"],
          displayForm: "Existante Pré",
          normalized: "existante pre",
        },
        slug: `existante-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });

    const confirmed = await doImport(
      authed("http://localhost/api/v1/import", {
        treeId: tree.id,
        content: GEDCOM,
        confirm: true,
      }),
    );
    const { import: importRecord } = (await confirmed.json()) as {
      import: { id: string };
    };
    expect(await prisma.person.count()).toBe(3);

    const rb = await rollback(
      authed(`http://localhost/api/v1/import/${importRecord.id}/rollback`),
      { params: Promise.resolve({ id: importRecord.id }) },
    );
    expect(rb.status).toBe(200);

    // seules les 2 personnes importées sont supprimées
    expect(await prisma.person.count()).toBe(1);
    expect(await prisma.person.findUnique({ where: { id: existing.id } })).toBeTruthy();
    expect((await prisma.import.findUnique({ where: { id: importRecord.id } }))?.status).toBe("ROLLED_BACK");
  });

  it("exporte en JSON les personnes de l'arbre", async () => {
    const tree = await createTestTree(userId);
    await prisma.person.create({
      data: {
        name: {
          givenNames: ["Jean"],
          surnameParts: ["Martin"],
          displayForm: "Jean Martin",
          normalized: "jean martin",
        },
        slug: `jean-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });

    const response = await doExport(
      new NextRequest(
        `http://localhost/api/v1/export?treeId=${tree.id}&format=json`,
        { headers: { Cookie: `genio_session=${token}` } },
      ),
    );
    expect(response.status).toBe(200);
    const text = await response.text();
    const parsed = JSON.parse(text) as { tree: { name: string }; persons: unknown[] };
    expect(parsed.tree.name).toBe(tree.name);
    expect(parsed.persons).toHaveLength(1);
  });

  it("refuse l'export sans permission EXPORT", async () => {
    const owner = await createTestUser();
    const reader = await createTestUser();
    const tree = await createTestTree(owner.user.id);
    await prisma.treeMember.create({
      data: { treeId: tree.id, userId: reader.user.id, role: "READER" },
    });

    const response = await doExport(
      new NextRequest(
        `http://localhost/api/v1/export?treeId=${tree.id}`,
        { headers: { Cookie: `genio_session=${reader.token}` } },
      ),
    );
    expect(response.status).toBe(403);
  });
});