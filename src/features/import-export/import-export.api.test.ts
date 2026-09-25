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

const GEDCOM_WITH_FAMILY = `0 HEAD
0 @I1@ INDI
1 NAME Jean /Martin/
0 @I2@ INDI
1 NAME Marie /Durand/
0 @I3@ INDI
1 NAME Paul /Martin/
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
1 CHIL @I3@
`;

// Un fils portant le même nom que son père (courant en généalogie) : deux
// INDI distincts (xref différents) mais un nom normalisé identique.
const GEDCOM_SAME_NAME_ACROSS_GENERATIONS = `0 HEAD
0 @I1@ INDI
1 NAME Nicolas /Louvet/
0 @I2@ INDI
1 NAME Louise /Denis/
0 @I3@ INDI
1 NAME Nicolas /Louvet/
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
1 CHIL @I3@
`;

type ConfirmedImport = { id: string; created: number; skippedDuplicates: number };

// POST /api/v1/import (confirm: true) répond en NDJSON (progression + événement
// final "done") plutôt qu'en JSON simple — voir readImportStream côté client.
async function readConfirmedImport(response: Response): Promise<ConfirmedImport> {
  const reader = response.body?.getReader();
  if (!reader) {
    const body = (await response.json()) as { import: ConfirmedImport };
    return body.import;
  }
  const decoder = new TextDecoder();
  let buffer = "";
  let result: ConfirmedImport | undefined;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newlineIndex = buffer.indexOf("\n");
    while (newlineIndex !== -1) {
      const line = buffer.slice(0, newlineIndex).trim();
      buffer = buffer.slice(newlineIndex + 1);
      if (line) {
        const event = JSON.parse(line) as { type: string; import?: ConfirmedImport; message?: string };
        if (event.type === "done" && event.import) result = event.import;
        if (event.type === "error") throw new Error(event.message);
      }
      newlineIndex = buffer.indexOf("\n");
    }
  }
  if (!result) throw new Error("import stream did not complete");
  return result;
}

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
    await prisma.assertion.deleteMany();
    await prisma.citation.deleteMany();
    await prisma.source.deleteMany();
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

    const importResult = await readConfirmedImport(response);
    expect(importResult.created).toBe(2);
    expect(importResult.skippedDuplicates).toBe(0);
    expect(await prisma.person.count()).toBe(2);
    expect(await prisma.import.count()).toBe(1);
  });

  it("confirme l'import en créant aussi l'union et les liens parent-enfant du GEDCOM", async () => {
    const tree = await createTestTree(userId);

    const response = await doImport(
      authed("http://localhost/api/v1/import", {
        treeId: tree.id,
        content: GEDCOM_WITH_FAMILY,
        confirm: true,
      }),
    );
    expect(response.status).toBe(201);
    await readConfirmedImport(response);
    expect(await prisma.person.count()).toBe(3);

    const unions = await prisma.relation.findMany({ where: { treeId: tree.id, type: "UNION" } });
    expect(unions).toHaveLength(1);
    const parentChild = await prisma.relation.findMany({
      where: { treeId: tree.id, type: "PARENT_CHILD" },
    });
    // Un lien PARENT_CHILD par (parent, enfant) : 2 parents × 1 enfant.
    expect(parentChild).toHaveLength(2);
  });

  it("confirme l'import même quand un parent et son enfant portent le même nom", async () => {
    // Régression : deux INDI du même fichier avec un nom identique (père et
    // fils) ne doivent jamais être fusionnés en une seule personne — sinon
    // la famille les liant produit une relation PARENT_CHILD dont le parent
    // et l'enfant seraient la même personne, ce qui viole l'unicité en base
    // et faisait échouer tout l'import.
    const tree = await createTestTree(userId);

    const response = await doImport(
      authed("http://localhost/api/v1/import", {
        treeId: tree.id,
        content: GEDCOM_SAME_NAME_ACROSS_GENERATIONS,
        confirm: true,
      }),
    );
    expect(response.status).toBe(201);

    const importResult = await readConfirmedImport(response);
    expect(importResult.created).toBe(3);
    expect(await prisma.person.count()).toBe(3);
    const parentChild = await prisma.relation.findMany({
      where: { treeId: tree.id, type: "PARENT_CHILD" },
    });
    expect(parentChild).toHaveLength(2);
  });

  it("confirme l'import en créant les sources et citations du GEDCOM", async () => {
    const tree = await createTestTree(userId);
    const gedcomWithSource = `0 HEAD
0 @I1@ INDI
1 NAME Jean /Martin/
1 SOUR @S1@
2 PAGE Acte de naissance, vue 12
2 QUAY 3
0 @I2@ INDI
1 NAME Marie /Durand/
0 @S1@ SOUR
1 TITL Registre paroissial de Rouen
1 AUTH Archives départementales
`;

    const response = await doImport(
      authed("http://localhost/api/v1/import", {
        treeId: tree.id,
        content: gedcomWithSource,
        confirm: true,
      }),
    );
    expect(response.status).toBe(201);
    await readConfirmedImport(response);

    const sources = await prisma.source.findMany({ where: { treeId: tree.id } });
    expect(sources).toHaveLength(1);
    expect(sources[0].title).toBe("Registre paroissial de Rouen");
    expect(sources[0].repository).toBe("Archives départementales");

    const citations = await prisma.citation.findMany({ where: { sourceId: sources[0].id } });
    expect(citations).toHaveLength(1);
    expect(citations[0].location).toBe("Acte de naissance, vue 12");

    const assertions = await prisma.assertion.findMany({ where: { treeId: tree.id } });
    expect(assertions).toHaveLength(1);
    expect(assertions[0].confidence).toBe("HIGH");
    expect(assertions[0].citationId).toBe(citations[0].id);
  });

  it("annule (rollback) un import avec relations sans laisser de relation orpheline", async () => {
    const tree = await createTestTree(userId);

    const confirmed = await doImport(
      authed("http://localhost/api/v1/import", {
        treeId: tree.id,
        content: GEDCOM_WITH_FAMILY,
        confirm: true,
      }),
    );
    const importRecord = await readConfirmedImport(confirmed);
    expect(await prisma.relation.count({ where: { treeId: tree.id } })).toBe(3);

    const rb = await rollback(
      authed(`http://localhost/api/v1/import/${importRecord.id}/rollback`),
      { params: Promise.resolve({ id: importRecord.id }) },
    );
    expect(rb.status).toBe(200);
    expect(await prisma.person.count()).toBe(0);
    expect(await prisma.relation.count({ where: { treeId: tree.id } })).toBe(0);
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
    const importRecord = await readConfirmedImport(confirmed);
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