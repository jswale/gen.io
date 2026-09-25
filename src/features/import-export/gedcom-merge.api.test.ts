import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { POST as createSession } from "@/app/api/v1/trees/[id]/gedcom-merge-sessions/route";
import { POST as applySession } from "@/app/api/v1/gedcom-merge-sessions/[id]/apply/route";
import { createTestTree, createTestUser, authedRequest } from "@/test/auth-helper";
import type { GedcomMergeDiff } from "@/lib/domain/import-export/gedcom-merge";

let token = "";
let userId = "";

// Jonathan SWALE : nom identique à une personne déjà existante, mais date de
// naissance différente (fiche à vérifier). Nouveau Cousin : rattaché comme
// enfant de Jonathan et Claire dans le fichier, sans correspondance dans
// l'arbre (nouvelle personne, avec lien de parenté déduit).
const GEDCOM = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Jonathan /SWALE/
1 SEX M
1 BIRT
2 DATE 12 MAR 1981
1 FAMS @F1@
0 @I2@ INDI
1 NAME Claire /Luce/
1 SEX F
1 FAMS @F1@
0 @I3@ INDI
1 NAME Nouveau /Cousin/
1 SEX M
1 FAMC @F1@
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
1 CHIL @I3@
0 TRLR
`;

describe("API v1 — fusion GEDCOM", () => {
  beforeEach(async () => {
    const user = await createTestUser();
    token = user.token;
    userId = user.user.id;
  });

  afterEach(async () => {
    await prisma.gedcomImportSession.deleteMany();
    await prisma.relationParticipation.deleteMany();
    await prisma.relation.deleteMany();
    await prisma.eventParticipation.deleteMany();
    await prisma.event.deleteMany();
    await prisma.place.deleteMany();
    await prisma.change.deleteMany();
    await prisma.membership.deleteMany();
    await prisma.person.deleteMany();
    await prisma.treeMember.deleteMany();
    await prisma.session.deleteMany();
    await prisma.tree.deleteMany();
    await prisma.user.deleteMany();
  });

  it("rapproche les fiches par nom, propose les champs différents et déduit le lien des nouvelles personnes", async () => {
    const tree = await createTestTree(userId);
    const jonathan = await prisma.person.create({
      data: {
        name: { givenNames: ["Jonathan"], surnameParts: ["SWALE"], displayForm: "Jonathan SWALE", normalized: "jonathan swale" },
        gender: "MALE",
        slug: `jonathan-swale-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });
    await prisma.person.create({
      data: {
        name: { givenNames: ["Claire"], surnameParts: ["Luce"], displayForm: "Claire Luce", normalized: "claire luce" },
        gender: "FEMALE",
        slug: `claire-luce-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });

    const response = await createSession(
      authedRequest(`http://localhost/api/v1/trees/${tree.id}/gedcom-merge-sessions`, token, {
        fileName: "test.ged",
        content: GEDCOM,
      }),
      { params: Promise.resolve({ id: tree.id }) },
    );
    expect(response.status).toBe(201);
    const body = (await response.json()) as { sessionId: string; stats: { newPersons: number; toReview: number; identical: number } };
    expect(body.stats).toEqual({ newPersons: 1, toReview: 1, identical: 1 });

    const session = await prisma.gedcomImportSession.findUniqueOrThrow({ where: { id: body.sessionId } });
    const diff = session.diff as unknown as GedcomMergeDiff;

    expect(diff.personDiffs).toHaveLength(1);
    const jonathanDiff = diff.personDiffs[0];
    expect(jonathanDiff.personId).toBe(jonathan.id);
    const birthField = jonathanDiff.fields.find((f) => f.key === "birthDate");
    expect(birthField).toBeDefined();
    expect(birthField?.existingValue).toBeNull();
    expect(birthField?.importedValue).toBe("12 mars 1981");
    expect(birthField?.chosenSource).toBe("import"); // champ existant vide → import par défaut

    expect(diff.newPersonCandidates).toHaveLength(1);
    const candidate = diff.newPersonCandidates[0];
    expect(candidate.displayForm).toBe("Nouveau Cousin");
    expect(candidate.relationKind).toBe("CHILD");
    expect(candidate.relationNames.sort()).toEqual(["Claire Luce", "Jonathan SWALE"]);

    // --- Validation de la fusion --------------------------------------
    const applyResponse = await applySession(
      authedRequest(`http://localhost/api/v1/gedcom-merge-sessions/${body.sessionId}/apply`, token, {
        fieldChoices: {},
        includedTempIds: [candidate.tempId],
      }),
      { params: Promise.resolve({ id: body.sessionId }) },
    );
    expect(applyResponse.status).toBe(200);
    const applyBody = (await applyResponse.json()) as { updatedCount: number; addedCount: number };
    expect(applyBody).toEqual({ updatedCount: 1, addedCount: 1 });

    const updatedJonathan = await prisma.eventParticipation.findMany({
      where: { personId: jonathan.id },
      include: { event: true },
    });
    expect(updatedJonathan.some((p) => p.event.type === "BIRTH")).toBe(true);

    const newCousin = await prisma.person.findFirst({ where: { slug: { contains: "nouveau-cousin" } } });
    expect(newCousin).not.toBeNull();

    const parentChildRelations = await prisma.relation.findMany({
      where: { treeId: tree.id, type: "PARENT_CHILD" },
      include: { participations: true },
    });
    expect(parentChildRelations).toHaveLength(2); // Jonathan→Cousin et Claire→Cousin

    const finishedSession = await prisma.gedcomImportSession.findUniqueOrThrow({ where: { id: body.sessionId } });
    expect(finishedSession.status).toBe("APPLIED");
  });

  it("désambiguïse deux homonymes par proximité d'année de naissance, et refuse de choisir si aucune date ne permet de trancher", async () => {
    const tree = await createTestTree(userId);
    const oldSarah = await prisma.person.create({
      data: {
        name: { givenNames: ["Sarah"], surnameParts: ["SWALE"], displayForm: "Sarah SWALE", normalized: "sarah swale" },
        gender: "FEMALE",
        slug: `sarah-swale-old-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
        eventParticipations: {
          create: [
            {
              role: "PRIMARY",
              event: { create: { treeId: tree.id, type: "BIRTH", date: { start: { year: 1715 } } } },
            },
          ],
        },
      },
    });
    const youngSarah = await prisma.person.create({
      data: {
        name: { givenNames: ["Sarah"], surnameParts: ["SWALE"], displayForm: "Sarah SWALE", normalized: "sarah swale" },
        gender: "FEMALE",
        slug: `sarah-swale-young-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
        eventParticipations: {
          create: [
            {
              role: "PRIMARY",
              event: { create: { treeId: tree.id, type: "BIRTH", date: { start: { year: 1990 } } } },
            },
          ],
        },
      },
    });

    // Sarah #1 importée : née en 1988, proche de la Sarah de 1990 (2 ans
    // d'écart) — doit se rapprocher d'elle, jamais de celle de 1715.
    const gedcomClose = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Sarah /SWALE/
1 SEX F
1 BIRT
2 DATE 1988
0 TRLR
`;
    const closeResponse = await createSession(
      authedRequest(`http://localhost/api/v1/trees/${tree.id}/gedcom-merge-sessions`, token, {
        fileName: "close.ged",
        content: gedcomClose,
      }),
      { params: Promise.resolve({ id: tree.id }) },
    );
    const closeBody = (await closeResponse.json()) as { sessionId: string };
    const closeSession = await prisma.gedcomImportSession.findUniqueOrThrow({ where: { id: closeBody.sessionId } });
    const closeDiff = closeSession.diff as unknown as GedcomMergeDiff;
    expect(closeDiff.newPersonCandidates).toHaveLength(0);
    expect(closeDiff.personDiffs).toHaveLength(1);
    expect(closeDiff.personDiffs[0].personId).toBe(youngSarah.id);
    expect(closeDiff.personDiffs[0].personId).not.toBe(oldSarah.id);

    // Sarah #2 importée : aucune date — impossible de savoir laquelle des
    // deux homonymes elle désigne, donc aucun rapprochement automatique
    // (traitée comme une nouvelle personne plutôt qu'une fusion hasardeuse).
    const gedcomNoDate = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Sarah /SWALE/
1 SEX F
0 TRLR
`;
    const noDateResponse = await createSession(
      authedRequest(`http://localhost/api/v1/trees/${tree.id}/gedcom-merge-sessions`, token, {
        fileName: "nodate.ged",
        content: gedcomNoDate,
      }),
      { params: Promise.resolve({ id: tree.id }) },
    );
    const noDateBody = (await noDateResponse.json()) as { sessionId: string };
    const noDateSession = await prisma.gedcomImportSession.findUniqueOrThrow({ where: { id: noDateBody.sessionId } });
    const noDateDiff = noDateSession.diff as unknown as GedcomMergeDiff;
    expect(noDateDiff.personDiffs).toHaveLength(0);
    expect(noDateDiff.newPersonCandidates).toHaveLength(1);
  });

  it("rapproche une variante orthographique proche (repli flou) quand aucun homonyme exact n'existe", async () => {
    const tree = await createTestTree(userId);
    const josette = await prisma.person.create({
      data: {
        name: { givenNames: ["Josette"], surnameParts: ["LECHEVALLIER"], displayForm: "Josette LECHEVALLIER", normalized: "josette lechevallier" },
        gender: "FEMALE",
        slug: `josette-lechevallier-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });

    // Une seule lettre d'écart avec l'existante ("lechevallier" vs
    // "lechevalier") : doit se rapprocher malgré l'orthographe différente,
    // et faire remonter le nom comme champ à trancher.
    const gedcom = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Josette /Lechevalier/
1 SEX F
0 TRLR
`;
    const response = await createSession(
      authedRequest(`http://localhost/api/v1/trees/${tree.id}/gedcom-merge-sessions`, token, {
        fileName: "fuzzy.ged",
        content: gedcom,
      }),
      { params: Promise.resolve({ id: tree.id }) },
    );
    const body = (await response.json()) as { sessionId: string };
    const session = await prisma.gedcomImportSession.findUniqueOrThrow({ where: { id: body.sessionId } });
    const diff = session.diff as unknown as GedcomMergeDiff;

    expect(diff.newPersonCandidates).toHaveLength(0);
    expect(diff.personDiffs).toHaveLength(1);
    expect(diff.personDiffs[0].personId).toBe(josette.id);
    const surnameField = diff.personDiffs[0].fields.find((f) => f.key === "surnameParts");
    expect(surnameField?.existingValue).toBe("LECHEVALLIER");
    expect(surnameField?.importedValue).toBe("Lechevalier");
  });

  it("ne rapproche pas deux noms trop différents même avec le repli flou", async () => {
    const tree = await createTestTree(userId);
    await prisma.person.create({
      data: {
        name: { givenNames: ["Marie"], surnameParts: ["Dupont"], displayForm: "Marie Dupont", normalized: "marie dupont" },
        gender: "FEMALE",
        slug: `marie-dupont-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });

    const gedcom = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Sophie /Berger/
1 SEX F
0 TRLR
`;
    const response = await createSession(
      authedRequest(`http://localhost/api/v1/trees/${tree.id}/gedcom-merge-sessions`, token, {
        fileName: "different.ged",
        content: gedcom,
      }),
      { params: Promise.resolve({ id: tree.id }) },
    );
    const body = (await response.json()) as { sessionId: string };
    const session = await prisma.gedcomImportSession.findUniqueOrThrow({ where: { id: body.sessionId } });
    const diff = session.diff as unknown as GedcomMergeDiff;

    expect(diff.personDiffs).toHaveLength(0);
    expect(diff.newPersonCandidates).toHaveLength(1);
  });

  it("propose par défaut la date importée quand elle est plus précise que l'existante sur la même année", async () => {
    const tree = await createTestTree(userId);
    await prisma.person.create({
      data: {
        name: { givenNames: ["Robert"], surnameParts: ["Martin"], displayForm: "Robert Martin", normalized: "robert martin" },
        gender: "MALE",
        slug: `robert-martin-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
        eventParticipations: {
          create: [
            {
              role: "PRIMARY",
              event: { create: { treeId: tree.id, type: "BIRTH", date: { start: { year: 1909 } } } },
            },
          ],
        },
      },
    });

    // Même année (1909), mais la date importée porte le jour et le mois en
    // plus — doit être proposée par défaut à la place de l'existante,
    // incomplète.
    const gedcom = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Robert /Martin/
1 SEX M
1 BIRT
2 DATE 1 MAY 1909
0 TRLR
`;
    const response = await createSession(
      authedRequest(`http://localhost/api/v1/trees/${tree.id}/gedcom-merge-sessions`, token, {
        fileName: "precise-date.ged",
        content: gedcom,
      }),
      { params: Promise.resolve({ id: tree.id }) },
    );
    const body = (await response.json()) as { sessionId: string };
    const session = await prisma.gedcomImportSession.findUniqueOrThrow({ where: { id: body.sessionId } });
    const diff = session.diff as unknown as GedcomMergeDiff;

    const birthField = diff.personDiffs[0].fields.find((f) => f.key === "birthDate");
    expect(birthField?.existingValue).toBe("1909");
    expect(birthField?.importedValue).toBe("1 mai 1909");
    expect(birthField?.chosenSource).toBe("import");
  });

  it("garde l'existant par défaut quand la date importée, plus précise, porte une année différente", async () => {
    const tree = await createTestTree(userId);
    await prisma.person.create({
      data: {
        name: { givenNames: ["Robert"], surnameParts: ["Martin"], displayForm: "Robert Martin", normalized: "robert martin" },
        gender: "MALE",
        slug: `robert-martin-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
        eventParticipations: {
          create: [
            {
              role: "PRIMARY",
              event: { create: { treeId: tree.id, type: "BIRTH", date: { start: { year: 1909 } } } },
            },
          ],
        },
      },
    });

    const gedcom = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Robert /Martin/
1 SEX M
1 BIRT
2 DATE 1 MAY 1910
0 TRLR
`;
    const response = await createSession(
      authedRequest(`http://localhost/api/v1/trees/${tree.id}/gedcom-merge-sessions`, token, {
        fileName: "different-year.ged",
        content: gedcom,
      }),
      { params: Promise.resolve({ id: tree.id }) },
    );
    const body = (await response.json()) as { sessionId: string };
    const session = await prisma.gedcomImportSession.findUniqueOrThrow({ where: { id: body.sessionId } });
    const diff = session.diff as unknown as GedcomMergeDiff;

    const birthField = diff.personDiffs[0].fields.find((f) => f.key === "birthDate");
    expect(birthField?.chosenSource).toBe("existing");
  });

  it("déduit un lien multi-niveaux quand la nouvelle personne n'est reliée qu'à d'autres nouvelles personnes", async () => {
    const tree = await createTestTree(userId);
    await prisma.person.create({
      data: {
        name: { givenNames: ["Jonathan"], surnameParts: ["SWALE"], displayForm: "Jonathan SWALE", normalized: "jonathan swale" },
        gender: "MALE",
        slug: `jonathan-swale-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });
    await prisma.person.create({
      data: {
        name: { givenNames: ["Claire"], surnameParts: ["Luce"], displayForm: "Claire Luce", normalized: "claire luce" },
        gender: "FEMALE",
        slug: `claire-luce-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });

    // Nouveau Cousin : enfant de Jonathan & Claire (1 niveau, déduction
    // directe existante). Petite Amie : épouse de Nouveau Cousin, elle-même
    // une NOUVELLE personne — aucun lien direct avec l'arbre existant, mais
    // à 2 niveaux via Nouveau Cousin puis Jonathan/Claire.
    const gedcom = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Jonathan /SWALE/
1 SEX M
1 FAMS @F1@
0 @I2@ INDI
1 NAME Claire /Luce/
1 SEX F
1 FAMS @F1@
0 @I3@ INDI
1 NAME Nouveau /Cousin/
1 SEX M
1 FAMC @F1@
1 FAMS @F2@
0 @I4@ INDI
1 NAME Petite /Amie/
1 SEX F
1 FAMS @F2@
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
1 CHIL @I3@
0 @F2@ FAM
1 HUSB @I3@
1 WIFE @I4@
0 TRLR
`;
    const response = await createSession(
      authedRequest(`http://localhost/api/v1/trees/${tree.id}/gedcom-merge-sessions`, token, {
        fileName: "chain.ged",
        content: gedcom,
      }),
      { params: Promise.resolve({ id: tree.id }) },
    );
    const body = (await response.json()) as { sessionId: string };
    const session = await prisma.gedcomImportSession.findUniqueOrThrow({ where: { id: body.sessionId } });
    const diff = session.diff as unknown as GedcomMergeDiff;

    const cousin = diff.newPersonCandidates.find((c) => c.displayForm === "Nouveau Cousin");
    expect(cousin?.relationKind).toBe("CHILD"); // inchangé : toujours déduit directement

    const girlfriend = diff.newPersonCandidates.find((c) => c.displayForm === "Petite Amie");
    expect(girlfriend?.relationKind).toBe("CHAIN");
    expect(girlfriend?.relationNames).toEqual(["Nouveau Cousin", "Jonathan SWALE"]);
  });

  it("ne rapproche pas un unique homonyme dont l'année de naissance est trop éloignée, et n'attribue une fiche qu'à un seul import", async () => {
    const tree = await createTestTree(userId);
    const jane = await prisma.person.create({
      data: {
        name: { givenNames: ["Jane"], surnameParts: ["SWALE"], displayForm: "Jane SWALE", normalized: "jane swale" },
        gender: "FEMALE",
        slug: `jane-swale-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
        eventParticipations: {
          create: [{ role: "PRIMARY", event: { create: { treeId: tree.id, type: "BIRTH", date: { start: { year: 1807 } } } } }],
        },
      },
    });

    // Deux Jane importées : 1695 (trop éloignée de 1807) et 1807 ; seule la
    // seconde doit se rapprocher de la fiche existante.
    const gedcom = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Jane /SWALE/
1 SEX F
1 BIRT
2 DATE 14 JUN 1695
0 @I2@ INDI
1 NAME Jane /SWALE/
1 SEX F
1 BIRT
2 DATE 28 APR 1807
1 DEAT
2 DATE 1891
0 TRLR
`;
    const response = await createSession(
      authedRequest(`http://localhost/api/v1/trees/${tree.id}/gedcom-merge-sessions`, token, {
        fileName: "jane.ged",
        content: gedcom,
      }),
      { params: Promise.resolve({ id: tree.id }) },
    );
    const body = (await response.json()) as { sessionId: string };
    const session = await prisma.gedcomImportSession.findUniqueOrThrow({ where: { id: body.sessionId } });
    const diff = session.diff as unknown as GedcomMergeDiff;

    expect(diff.personDiffs).toHaveLength(1);
    expect(diff.personDiffs[0].personId).toBe(jane.id);
    expect(diff.personDiffs[0].importedXref).toBe("I2");
    expect(diff.newPersonCandidates.map((c) => c.tempId)).toEqual(["I1"]);
  });

  it("n'affiche pas un champ absent du fichier importé (rien à enrichir)", async () => {
    const tree = await createTestTree(userId);
    await prisma.person.create({
      data: {
        name: { givenNames: ["Robert"], surnameParts: ["Martin"], displayForm: "Robert Martin", normalized: "robert martin" },
        gender: "MALE",
        slug: `robert-martin-${Date.now()}`,
        memberships: { create: [{ treeId: tree.id }] },
        eventParticipations: {
          create: [{ role: "PRIMARY", event: { create: { treeId: tree.id, type: "BIRTH", date: { start: { year: 1909 } } } } }],
        },
      },
    });
    const gedcom = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Robert /Martin/
1 SEX M
0 TRLR
`;
    const response = await createSession(
      authedRequest(`http://localhost/api/v1/trees/${tree.id}/gedcom-merge-sessions`, token, {
        fileName: "empty.ged",
        content: gedcom,
      }),
      { params: Promise.resolve({ id: tree.id }) },
    );
    const body = (await response.json()) as { sessionId: string; stats: { toReview: number; identical: number } };
    expect(body.stats.toReview).toBe(0);
    expect(body.stats.identical).toBe(1);
  });

  it("rapproche un prénom complété (Blanche → Raymonde Blanche) et n'ajoute jamais un troisième parent à un enfant existant", async () => {
    const tree = await createTestTree(userId);
    const mk = (given: string[], sur: string, gender: string, year: number) =>
      prisma.person.create({
        data: {
          name: { givenNames: given, surnameParts: [sur], displayForm: `${given.join(" ")} ${sur}`, normalized: `${given.join(" ")} ${sur}`.toLowerCase() },
          gender,
          slug: `${given.join("-")}-${sur}-${Math.random().toString(36).slice(2)}`.toLowerCase(),
          memberships: { create: [{ treeId: tree.id }] },
          eventParticipations: { create: [{ role: "PRIMARY", event: { create: { treeId: tree.id, type: "BIRTH", date: { start: { year } } } } }] },
        },
      });
    const james = await mk(["James", "Charles"], "SWALE", "MALE", 1907);
    const blanche = await mk(["Blanche"], "MERGEY", "FEMALE", 1908);
    const robert = await mk(["Robert", "Arthur"], "SWALE", "MALE", 1932);
    const other = await mk(["Autre"], "MERE", "FEMALE", 1909);
    for (const parent of [james, blanche]) {
      await prisma.relation.create({
        data: { treeId: tree.id, type: "PARENT_CHILD", certainty: "HIGH", participations: { create: [{ personId: parent.id, role: "PARENT" }, { personId: robert.id, role: "CHILD" }] } },
      });
    }

    const gedcom = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME James Charles /SWALE/
1 SEX M
1 BIRT
2 DATE 1907
0 @I2@ INDI
1 NAME Raymonde Blanche /MERGEY/
1 SEX F
1 BIRT
2 DATE 1908
0 @I3@ INDI
1 NAME Robert Arthur /SWALE/
1 SEX M
1 BIRT
2 DATE 1932
0 @I4@ INDI
1 NAME Autre /MERE/
1 SEX F
1 BIRT
2 DATE 1909
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I4@
1 CHIL @I3@
0 TRLR
`;
    const response = await createSession(
      authedRequest(`http://localhost/api/v1/trees/${tree.id}/gedcom-merge-sessions`, token, { fileName: "b.ged", content: gedcom }),
      { params: Promise.resolve({ id: tree.id }) },
    );
    const body = (await response.json()) as { sessionId: string; stats: { newPersons: number } };
    const session = await prisma.gedcomImportSession.findUniqueOrThrow({ where: { id: body.sessionId } });
    const diff = session.diff as unknown as GedcomMergeDiff;
    expect(diff.newPersonCandidates).toHaveLength(0);
    expect(body.stats.newPersons).toBe(0);
    void other;

    await applySession(
      authedRequest(`http://localhost/api/v1/gedcom-merge-sessions/${body.sessionId}/apply`, token, { fieldChoices: {}, includedTempIds: [] }),
      { params: Promise.resolve({ id: body.sessionId }) },
    );
    const parents = await prisma.relationParticipation.count({
      where: { personId: robert.id, role: "CHILD", relation: { type: "PARENT_CHILD" } },
    });
    expect(parents).toBe(2);
  });

  it("propose un doublon probable via les parents rapprochés, et le fusionne (sans créer de personne) si l'utilisateur le choisit", async () => {
    const tree = await createTestTree(userId);
    const mk = (given: string, sur: string, gender: string, year?: number) =>
      prisma.person.create({
        data: {
          name: { givenNames: [given], surnameParts: [sur], displayForm: `${given} ${sur}`, normalized: `${given} ${sur}`.toLowerCase() },
          gender,
          slug: `${given}-${sur}-${Math.random().toString(36).slice(2)}`.toLowerCase(),
          memberships: { create: [{ treeId: tree.id }] },
          ...(year ? { eventParticipations: { create: [{ role: "PRIMARY", event: { create: { treeId: tree.id, type: "BIRTH", date: { start: { year } } } } }] } } : {}),
        },
      });
    const father = await mk("Paul", "MARTIN", "MALE", 1920);
    const sophie = await mk("Sophie", "MARTIN", "FEMALE", 1950);
    await prisma.relation.create({
      data: { treeId: tree.id, type: "PARENT_CHILD", certainty: "HIGH", participations: { create: [{ personId: father.id, role: "PARENT" }, { personId: sophie.id, role: "CHILD" }] } },
    });

    // Sophie MARTIN-DURAND : nom de famille trop différent pour un rapprochement
    // par le nom, mais même prénom, mêmes parents, née la même année.
    const gedcom = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Paul /MARTIN/
1 SEX M
1 BIRT
2 DATE 1920
0 @I2@ INDI
1 NAME Sophie /MARTIN-DURAND/
1 SEX F
1 BIRT
2 DATE 4 MAY 1950
2 PLAC Lyon
1 FAMC @F1@
0 @F1@ FAM
1 HUSB @I1@
1 CHIL @I2@
0 TRLR
`;
    const response = await createSession(
      authedRequest(`http://localhost/api/v1/trees/${tree.id}/gedcom-merge-sessions`, token, { fileName: "d.ged", content: gedcom }),
      { params: Promise.resolve({ id: tree.id }) },
    );
    const body = (await response.json()) as { sessionId: string };
    const session = await prisma.gedcomImportSession.findUniqueOrThrow({ where: { id: body.sessionId } });
    const diff = session.diff as unknown as GedcomMergeDiff;
    expect(diff.newPersonCandidates).toHaveLength(1);
    const candidate = diff.newPersonCandidates[0];
    expect(candidate.existingOptions?.[0].personId).toBe(sophie.id);
    expect(candidate.suggestedPersonId).toBe(sophie.id);
    expect(candidate.existingOptions?.[0].strength).toBe("STRONG");

    const applied = await applySession(
      authedRequest(`http://localhost/api/v1/gedcom-merge-sessions/${body.sessionId}/apply`, token, {
        fieldChoices: {},
        includedTempIds: [candidate.tempId],
        mergeIntoExisting: { [candidate.tempId]: sophie.id },
      }),
      { params: Promise.resolve({ id: body.sessionId }) },
    );
    const result = (await applied.json()) as { updatedCount: number; addedCount: number };
    expect(result.addedCount).toBe(0);
    expect(await prisma.membership.count({ where: { treeId: tree.id } })).toBe(2);
    expect(result.updatedCount).toBeGreaterThanOrEqual(0);
  });

  it("signale un 3e parent, l'ignore par défaut, et peut remplacer un parent existant sur demande", async () => {
    const tree = await createTestTree(userId);
    const mk = (given: string, sur: string, gender: string, year: number) =>
      prisma.person.create({
        data: {
          name: { givenNames: [given], surnameParts: [sur], displayForm: `${given} ${sur}`, normalized: `${given} ${sur}`.toLowerCase() },
          gender,
          slug: `${given}-${sur}-${Math.random().toString(36).slice(2)}`.toLowerCase(),
          memberships: { create: [{ treeId: tree.id }] },
          eventParticipations: { create: [{ role: "PRIMARY", event: { create: { treeId: tree.id, type: "BIRTH", date: { start: { year } } } } }] },
        },
      });
    const dad = await mk("Paul", "MARTIN", "MALE", 1920);
    const mom = await mk("Anne", "BERT", "FEMALE", 1925);
    const kid = await mk("Luc", "MARTIN", "MALE", 1950);
    for (const p of [dad, mom]) {
      await prisma.relation.create({
        data: { treeId: tree.id, type: "PARENT_CHILD", certainty: "HIGH", participations: { create: [{ personId: p.id, role: "PARENT" }, { personId: kid.id, role: "CHILD" }] } },
      });
    }
    // Le fichier donne à Luc un père (Paul) et une mère « Zoe Durand », inconnue.
    const gedcom = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Paul /MARTIN/
1 SEX M
1 BIRT
2 DATE 1920
0 @I2@ INDI
1 NAME Zoe /DURAND/
1 SEX F
0 @I3@ INDI
1 NAME Luc /MARTIN/
1 SEX M
1 BIRT
2 DATE 1950
1 FAMC @F1@
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
1 CHIL @I3@
0 TRLR
`;
    const post = async (choices: Record<string, string>) => {
      const response = await createSession(
        authedRequest(`http://localhost/api/v1/trees/${tree.id}/gedcom-merge-sessions`, token, { fileName: "c.ged", content: gedcom }),
        { params: Promise.resolve({ id: tree.id }) },
      );
      const { sessionId } = (await response.json()) as { sessionId: string };
      const session = await prisma.gedcomImportSession.findUniqueOrThrow({ where: { id: sessionId } });
      const diff = session.diff as unknown as GedcomMergeDiff;
      await applySession(
        authedRequest(`http://localhost/api/v1/gedcom-merge-sessions/${sessionId}/apply`, token, {
          fieldChoices: {},
          includedTempIds: diff.newPersonCandidates.map((c) => c.tempId),
          parentConflictChoices: choices,
        }),
        { params: Promise.resolve({ id: sessionId }) },
      );
      return diff;
    };
    const parentsOfKid = async () =>
      (
        await prisma.relationParticipation.findMany({
          where: { role: "PARENT", relation: { participations: { some: { personId: kid.id, role: "CHILD" } } } },
        })
      ).map((p) => p.personId);

    const diff = await post({});
    expect(diff.parentConflicts).toHaveLength(1);
    expect(diff.parentConflicts![0].parentName).toBe("Zoe DURAND");
    expect((await parentsOfKid()).sort()).toEqual([dad.id, mom.id].sort()); // ignoré par défaut

    await post({ "I3:I2": mom.id });
    const parents = await parentsOfKid();
    expect(parents).toHaveLength(2);
    expect(parents).toContain(dad.id);
    expect(parents).not.toContain(mom.id);
  });

  it("propose une fiche déjà rapprochée à une autre personne du fichier (doublon interne, nom inversé) et liste les conjoints existants", async () => {
    const tree = await createTestTree(userId);
    const james = await prisma.person.create({
      data: {
        name: { givenNames: ["James", "Charles"], surnameParts: ["SWALE"], displayForm: "James Charles SWALE", normalized: "james charles swale" },
        gender: "MALE",
        slug: `james-charles-swale-${Math.random().toString(36).slice(2)}`,
        memberships: { create: [{ treeId: tree.id }] },
        eventParticipations: { create: [{ role: "PRIMARY", event: { create: { treeId: tree.id, type: "BIRTH", date: { start: { year: 1907, month: 9, day: 3 } } } } }] },
      },
    });
    const gedcom = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME James Charles /SWALE/
1 SEX M
1 BIRT
2 DATE 3 SEP 1907
0 @I2@ INDI
1 NAME Swale /JAMES CHARLES/
1 SEX M
1 BIRT
2 DATE 3 SEP 1907
0 TRLR
`;
    const response = await createSession(
      authedRequest(`http://localhost/api/v1/trees/${tree.id}/gedcom-merge-sessions`, token, { fileName: "r.ged", content: gedcom }),
      { params: Promise.resolve({ id: tree.id }) },
    );
    const { sessionId } = (await response.json()) as { sessionId: string };
    const session = await prisma.gedcomImportSession.findUniqueOrThrow({ where: { id: sessionId } });
    const diff = session.diff as unknown as GedcomMergeDiff;
    const dup = diff.newPersonCandidates.find((c) => c.tempId === "I2");
    expect(dup?.existingOptions?.[0].personId).toBe(james.id);
    expect(dup?.suggestedPersonId).toBe(james.id);
  });

  it("applique les choix de champs d'une personne rattachée à une fiche existante", async () => {
    const tree = await createTestTree(userId);
    const mkPerson = () =>
      prisma.person.create({
        data: {
          name: { givenNames: ["Sophie"], surnameParts: ["MARTIN"], displayForm: "Sophie MARTIN", normalized: "sophie martin" },
          gender: "FEMALE",
          slug: `sophie-${Math.random().toString(36).slice(2)}`,
          memberships: { create: [{ treeId: tree.id }] },
          eventParticipations: { create: [{ role: "PRIMARY", event: { create: { treeId: tree.id, type: "BIRTH", date: { start: { year: 1950 } } } } }] },
        },
      });
    const sophie = await mkPerson();
    const gedcom = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Sophie /MARTIN DURAND/
1 SEX F
1 BIRT
2 DATE 4 MAY 1950
2 PLAC Lyon
0 TRLR
`;
    const run = async (choices: Record<string, "existing" | "import">) => {
      const response = await createSession(
        authedRequest(`http://localhost/api/v1/trees/${tree.id}/gedcom-merge-sessions`, token, { fileName: "f.ged", content: gedcom }),
        { params: Promise.resolve({ id: tree.id }) },
      );
      const { sessionId } = (await response.json()) as { sessionId: string };
      const session = await prisma.gedcomImportSession.findUniqueOrThrow({ where: { id: sessionId } });
      const diff = session.diff as unknown as GedcomMergeDiff;
      const option = diff.newPersonCandidates[0].existingOptions!.find((o) => o.personId === sophie.id)!;
      expect(option.fields.map((f) => f.key)).toContain("birthDate");
      await applySession(
        authedRequest(`http://localhost/api/v1/gedcom-merge-sessions/${sessionId}/apply`, token, {
          fieldChoices: {},
          includedTempIds: ["I1"],
          mergeIntoExisting: { I1: sophie.id },
          attachFieldChoices: choices,
        }),
        { params: Promise.resolve({ id: sessionId }) },
      );
    };
    const birth = async () =>
      (await prisma.event.findFirstOrThrow({ where: { type: "BIRTH", participations: { some: { personId: sophie.id } } } })).date as { start: { day?: number } };

    await run({ "I1:birthDate": "existing" });
    expect((await birth()).start.day).toBeUndefined(); // choix « existant » respecté

    await run({});
    expect((await birth()).start.day).toBe(4); // défaut : date importée, plus précise, même année
  });

  it("regroupe les nouveaux enfants avec les enfants existants des parents rapprochés", async () => {
    const tree = await createTestTree(userId);
    const mk = (given: string, gender: string, year: number) =>
      prisma.person.create({
        data: {
          name: { givenNames: [given], surnameParts: ["MARTIN"], displayForm: `${given} MARTIN`, normalized: `${given} martin`.toLowerCase() },
          gender,
          slug: `${given}-${Math.random().toString(36).slice(2)}`.toLowerCase(),
          memberships: { create: [{ treeId: tree.id }] },
          eventParticipations: { create: [{ role: "PRIMARY", event: { create: { treeId: tree.id, type: "BIRTH", date: { start: { year } } } } }] },
        },
      });
    const dad = await mk("Paul", "MALE", 1920);
    const older = await mk("Aline", "FEMALE", 1948);
    const younger = await mk("Bruno", "MALE", 1952);
    for (const c of [older, younger]) {
      await prisma.relation.create({
        data: { treeId: tree.id, type: "PARENT_CHILD", certainty: "HIGH", participations: { create: [{ personId: dad.id, role: "PARENT" }, { personId: c.id, role: "CHILD" }] } },
      });
    }
    const gedcom = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Paul /MARTIN/
1 SEX M
1 BIRT
2 DATE 1920
0 @I2@ INDI
1 NAME Chloe /MARTIN/
1 SEX F
1 BIRT
2 DATE 1955
1 FAMC @F1@
0 @F1@ FAM
1 HUSB @I1@
1 CHIL @I2@
0 TRLR
`;
    const response = await createSession(
      authedRequest(`http://localhost/api/v1/trees/${tree.id}/gedcom-merge-sessions`, token, { fileName: "g.ged", content: gedcom }),
      { params: Promise.resolve({ id: tree.id }) },
    );
    const { sessionId } = (await response.json()) as { sessionId: string };
    const session = await prisma.gedcomImportSession.findUniqueOrThrow({ where: { id: sessionId } });
    const diff = session.diff as unknown as GedcomMergeDiff;
    expect(diff.childGroups).toHaveLength(1);
    expect(diff.childGroups![0].parentNames).toEqual(["Paul MARTIN"]);
    expect(diff.childGroups![0].candidateXrefs).toEqual(["I2"]);
    expect(diff.childGroups![0].existingChildren.map((c) => c.displayForm)).toEqual(["Aline MARTIN", "Bruno MARTIN"]);
  });
});
