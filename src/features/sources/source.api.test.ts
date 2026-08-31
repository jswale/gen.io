import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { GET as getSources, POST as postSource } from "@/app/api/v1/sources/route";
import { POST as postCitation } from "@/app/api/v1/citations/route";
import {
  GET as getAssertions,
  POST as postAssertion,
} from "@/app/api/v1/assertions/route";
import {
  createTestTree,
  createTestUser,
  authedRequest,
  authedGet,
} from "@/test/auth-helper";

let token = "";
let userId = "";

async function seed() {
  const tree = await createTestTree(userId);
  const person = await prisma.person.create({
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
  return { tree, person };
}

describe("API v1 — sources", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
  });

  afterEach(async () => {
    await prisma.assertion.deleteMany();
    await prisma.citation.deleteMany();
    await prisma.source.deleteMany();
    await prisma.membership.deleteMany();
    await prisma.person.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  it("crée une source avec un slug lisible", async () => {
    const { tree } = await seed();

    const response = await postSource(
      authedRequest("http://localhost/api/v1/sources", token, {
        treeId: tree.id,
        title: "Registre paroissial de Paris",
        type: "REGISTRY",
        reference: "GG1",
        repository: "Archives de Paris",
      }),
    );
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      source: { title: string; slug: string; type: string };
    };
    expect(body.source.title).toBe("Registre paroissial de Paris");
    expect(body.source.slug).toBe("registre-paroissial-de-paris");
    expect(body.source.type).toBe("REGISTRY");
  });

  it("rejette une source sans titre ou type inconnu", async () => {
    const { tree } = await seed();

    const noTitle = await postSource(
      authedRequest("http://localhost/api/v1/sources", token, {
        treeId: tree.id,
        title: "   ",
        type: "REGISTRY",
      }),
    );
    expect(noTitle.status).toBe(400);

    const badType = await postSource(
      authedRequest("http://localhost/api/v1/sources", token, {
        treeId: tree.id,
        title: "X",
        type: "ARCHIVE",
      }),
    );
    expect(badType.status).toBe(400);
  });

  it("liste les sources d'un arbre", async () => {
    const { tree } = await seed();
    await prisma.source.create({
      data: {
        treeId: tree.id,
        title: "Registre",
        slug: `registre-${Date.now()}`,
        type: "REGISTRY",
      },
    });

    const response = await getSources(
      authedGet(`http://localhost/api/v1/sources?treeId=${tree.id}`, token),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { sources: unknown[] };
    expect(body.sources).toHaveLength(1);
  });
});

describe("API v1 — citations", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
  });

  afterEach(async () => {
    await prisma.assertion.deleteMany();
    await prisma.citation.deleteMany();
    await prisma.source.deleteMany();
    await prisma.membership.deleteMany();
    await prisma.person.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  it("crée une citation liée à une source", async () => {
    const { tree } = await seed();
    const source = await prisma.source.create({
      data: {
        treeId: tree.id,
        title: "Registre",
        slug: `registre-${Date.now()}`,
        type: "REGISTRY",
      },
    });

    const response = await postCitation(
      authedRequest("http://localhost/api/v1/citations", token, {
        sourceId: source.id,
        location: "folio 12, acte n°34",
      }),
    );
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      citation: { sourceId: string; location: string };
    };
    expect(body.citation.sourceId).toBe(source.id);
    expect(body.citation.location).toBe("folio 12, acte n°34");
  });

  it("rejette une citation pour une source inconnue", async () => {
    const response = await postCitation(
      authedRequest("http://localhost/api/v1/citations", token, {
        sourceId: "inconnu",
        location: "folio 12",
      }),
    );
    expect(response.status).toBe(404);
  });
});

describe("API v1 — assertions", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
  });

  afterEach(async () => {
    await prisma.assertion.deleteMany();
    await prisma.citation.deleteMany();
    await prisma.source.deleteMany();
    await prisma.membership.deleteMany();
    await prisma.person.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  async function seedSourceWithCitation() {
    const { tree, person } = await seed();
    const source = await prisma.source.create({
      data: {
        treeId: tree.id,
        title: "Registre",
        slug: `registre-${Date.now()}`,
        type: "REGISTRY",
      },
    });
    const citation = await prisma.citation.create({
      data: { sourceId: source.id, location: "folio 12" },
    });
    return { tree, person, source, citation };
  }

  it("crée une assertion avec confiance basse et source", async () => {
    const { tree, person, source, citation } = await seedSourceWithCitation();

    const response = await postAssertion(
      authedRequest("http://localhost/api/v1/assertions", token, {
        treeId: tree.id,
        subjectId: person.id,
        predicate: "BIRTH_DATE",
        value: "vers 1800",
        sourceId: source.id,
        citationId: citation.id,
        confidence: "LOW",
      }),
    );
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      assertion: { predicate: string; value: string; confidence: string };
    };
    expect(body.assertion.predicate).toBe("BIRTH_DATE");
    expect(body.assertion.value).toBe("vers 1800");
    expect(body.assertion.confidence).toBe("LOW");
  });

  it("conserve les contradictions (deux sources, valeurs différentes)", async () => {
    const { tree, person, source, citation } = await seedSourceWithCitation();
    const source2 = await prisma.source.create({
      data: {
        treeId: tree.id,
        title: "Acte de baptême",
        slug: `acte-bapteme-${Date.now()}`,
        type: "DOCUMENT",
      },
    });

    const a1 = await postAssertion(
      authedRequest("http://localhost/api/v1/assertions", token, {
        treeId: tree.id,
        subjectId: person.id,
        predicate: "BIRTH_DATE",
        value: "vers 1800",
        sourceId: source.id,
        citationId: citation.id,
        confidence: "LOW",
      }),
    );
    const a2 = await postAssertion(
      authedRequest("http://localhost/api/v1/assertions", token, {
        treeId: tree.id,
        subjectId: person.id,
        predicate: "BIRTH_DATE",
        value: "3 mars 1800",
        sourceId: source2.id,
        confidence: "HIGH",
      }),
    );

    expect(a1.status).toBe(201);
    expect(a2.status).toBe(201);
    expect(await prisma.assertion.count()).toBe(2);
  });

  it("rejette une assertion pour une personne hors arbre", async () => {
    const { tree, source, citation } = await seedSourceWithCitation();
    const outsider = await prisma.person.create({
      data: {
        name: {
          givenNames: ["X"],
          surnameParts: ["Y"],
          displayForm: "X Y",
          normalized: "x y",
        },
        slug: `x-y-${Date.now()}`,
      },
    });

    const response = await postAssertion(
      authedRequest("http://localhost/api/v1/assertions", token, {
        treeId: tree.id,
        subjectId: outsider.id,
        predicate: "OCCUPATION",
        value: "Forgeron",
        sourceId: source.id,
        citationId: citation.id,
        confidence: "MEDIUM",
      }),
    );
    expect(response.status).toBe(400);
  });

  it("rejette une assertion pour une source d'un autre arbre", async () => {
    const { tree, person } = await seed();
    const otherTree = await createTestTree(userId);
    const otherSource = await prisma.source.create({
      data: {
        treeId: otherTree.id,
        title: "Autre",
        slug: `autre-${Date.now()}`,
        type: "BOOK",
      },
    });

    const response = await postAssertion(
      authedRequest("http://localhost/api/v1/assertions", token, {
        treeId: tree.id,
        subjectId: person.id,
        predicate: "OCCUPATION",
        value: "Forgeron",
        sourceId: otherSource.id,
        confidence: "MEDIUM",
      }),
    );
    expect(response.status).toBe(400);
  });

  it("liste les assertions d'une personne", async () => {
    const { tree, person, source } = await seedSourceWithCitation();

    await postAssertion(
      authedRequest("http://localhost/api/v1/assertions", token, {
        treeId: tree.id,
        subjectId: person.id,
        predicate: "OCCUPATION",
        value: "Forgeron",
        sourceId: source.id,
        confidence: "MEDIUM",
      }),
    );

    const response = await getAssertions(
      authedGet(
        `http://localhost/api/v1/assertions?treeId=${tree.id}&subjectId=${person.id}`,
        token,
      ),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { assertions: unknown[] };
    expect(body.assertions).toHaveLength(1);
  });
});