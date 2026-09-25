import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { hashToken } from "@/lib/security/password";
import { SESSION_COOKIE } from "@/lib/security/auth";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import { parseGedcom } from "@/lib/domain/import-export/gedcom";
import { slugify, uniqueSlug } from "@/lib/domain/slugs/slug";
import { createName } from "@/lib/domain/names/name";
import { serializeName } from "@/lib/domain/names/persist";
import { recordChange, CHANGE_ACTIONS } from "@/lib/audit/versioning";
import { OBJECT_TYPES } from "@/lib/domain/changes/change";
import { EVENT_TYPES, EVENT_ROLES } from "@/lib/domain/events/event";
import { PLACE_TYPES } from "@/lib/domain/places/place";
import { SOURCE_TYPES, ASSERTION_PREDICATES, ASSERTION_CONFIDENCE } from "@/lib/domain/sources/source";
import { formatDateValue, type DateValue } from "@/lib/domain/dates/date";

type PreviewPerson = {
  givenNames: string[];
  surnameParts: string[];
  displayForm: string;
  duplicate?: { slug: string; displayForm: string };
};

export async function POST(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  }
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session || session.expiresAt < new Date()) {
    return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  }
  const userId = session.userId;

  const body = await request.json().catch(() => null);
  const content = typeof body?.content === "string" ? body.content : "";
  const treeId = typeof body?.treeId === "string" ? body.treeId : null;
  const confirm = body?.confirm === true;
  const sourceFile = typeof body?.sourceFile === "string" ? body.sourceFile : "import.ged";

  if (!content.trim() || !treeId) {
    return NextResponse.json(
      { error: "Contenu et arbre requis." },
      { status: 400 },
    );
  }
  const auth = await requirePermission(request, treeId, PERMISSIONS.CREATE);
  if (auth instanceof NextResponse) return auth;

  // Détection du format : GEDCOM (lignes de niveau) sinon JSON.
  const isGedcom = /^\s*0\s/.test(content);
  let parsed: ReturnType<typeof parseGedcom> | null = null;
  if (isGedcom) {
    parsed = parseGedcom(content);
  } else {
    try {
      JSON.parse(content);
      parsed = { persons: [], families: [], sources: [], unhandled: [] }; // JSON brut accepté, mapping fin à étendre
    } catch {
      return NextResponse.json(
        { error: "Format non reconnu (GEDCOM ou JSON attendu)." },
        { status: 400 },
      );
    }
  }

  // Prévisualisation : doublons proposés par nom normalisé, jamais fusionnés.
  const existing = await prisma.person.findMany({
    where: { memberships: { some: { treeId } } },
    select: { id: true, slug: true, name: true },
  });
  const existingNormalized = new Map(
    existing.map((p) => {
      const name = createName({
        givenNames: (p.name as { givenNames?: string[] }).givenNames ?? [],
        surnameParts: (p.name as { surnameParts?: string[] }).surnameParts ?? [],
      });
      return [name.normalized, { id: p.id, slug: p.slug, displayForm: name.displayForm }];
    }),
  );

  const preview: PreviewPerson[] = parsed!.persons.map((person) => {
    const name = createName({
      givenNames: person.givenNames,
      surnameParts: person.surnameParts,
    });
    const duplicate = existingNormalized.get(name.normalized);
    return {
      givenNames: person.givenNames,
      surnameParts: person.surnameParts,
      displayForm: name.displayForm,
      ...(duplicate ? { duplicate: { slug: duplicate.slug, displayForm: duplicate.displayForm } } : {}),
    };
  });

  if (!confirm) {
    return NextResponse.json({
      format: isGedcom ? "GEDCOM" : "JSON",
      preview,
      warnings: isGedcom ? [] : ["L'import JSON brut est accepté ; le mapping fin sera étendu."],
      unhandled: parsed!.unhandled,
    });
  }

  // Confirmation : création des personnes manquantes + traçage de l'import,
  // en flux NDJSON (une ligne JSON par événement) pour que le client puisse
  // afficher une progression — un import GEDCOM traite chaque personne et
  // chaque famille en une requête Prisma séquentielle, ce qui peut prendre
  // plusieurs secondes pour un fichier de quelques dizaines de personnes.
  const total = parsed!.persons.length + (isGedcom ? parsed!.families.length : 0);
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      function send(event: object) {
        controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      }
      try {
        const result = await runImport({ send, total });
        send({ type: "done", import: result });
      } catch (error) {
        send({ type: "error", message: error instanceof Error ? error.message : "Erreur inconnue." });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    status: 201,
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8" },
  });

  async function runImport(
    { send, total }: { send: (event: object) => void; total: number },
  ) {
    return prisma.$transaction(
      async (tx) => {
        // Un import GEDCOM génère des centaines, voire des milliers,
        // d'écritures (personnes, événements, relations). Les exécuter dans
        // une transaction unique évite à SQLite de fsync/committer après
        // chaque instruction (le vrai coût, largement dominant devant le
        // temps de calcul) — un import qui prenait des dizaines de secondes
        // en écritures auto-commit tombe à quelques centaines de ms.
        return runImportTx(tx, { send, total });
      },
      // Le timeout par défaut des transactions interactives Prisma (5s) est
      // pensé pour des requêtes courtes ; un import de plusieurs centaines
      // de personnes peut prendre plus longtemps même en une transaction.
      { timeout: 300_000, maxWait: 10_000 },
    );
  }

  async function runImportTx(
    tx: Prisma.TransactionClient,
    { send, total }: { send: (event: object) => void; total: number },
  ) {
    // Unicité de `Person.slug` : globale (toute la base), pas seulement dans
    // l'arbre importé — précharger les slugs existants une seule fois évite
    // une requête `findUnique` par personne (voire par candidat `-2`, `-3`…)
    // dans la boucle ci-dessous.
    const allSlugs = new Set(
      (await tx.person.findMany({ select: { slug: true } })).map((p) => p.slug),
    );

    // `personIdByXref` retient, pour chaque personne du GEDCOM (créée ou déjà
    // existante en doublon), l'id réellement utilisable en base — nécessaire
    // ci-dessous pour reconstituer les unions/liens parent-enfant à partir des
    // familles (`parsed.families`, référencées par xref).
    const createdPersonIds: string[] = [];
    const personIdByXref = new Map<string, string>();
    // Un même lieu (texte PLAC) peut apparaître pour plusieurs événements —
    // on ne crée qu'une seule fois le `Place` correspondant par import.
    const placeIdByName = new Map<string, string>();
    async function resolvePlaceId(name: string | undefined): Promise<string | undefined> {
      if (!name) return undefined;
      const cached = placeIdByName.get(name);
      if (cached) return cached;
      const created = await tx.place.create({
        data: { treeId, name, type: PLACE_TYPES.OTHER },
      });
      placeIdByName.set(name, created.id);
      return created.id;
    }
    // Le modèle Event n'a pas de champ « âge » dédié : GEDCOM AGE (âge de la
    // personne au moment du fait) rejoint donc la description, à la suite
    // d'une éventuelle note/cause déjà présente.
    function descriptionWithAge(note: string | undefined, age: string | undefined): string | undefined {
      const ageText = age ? `Âge : ${age}` : undefined;
      return [note, ageText].filter((v): v is string => Boolean(v)).join(" — ") || undefined;
    }
    async function createFactEvent(
      fact: { type: string; title?: string; date?: DateValue; place?: string; note?: string; age?: string },
      participants: { personId: string; role: string }[],
    ): Promise<string | undefined> {
      if (participants.length === 0) return undefined;
      const placeId = await resolvePlaceId(fact.place);
      const description = descriptionWithAge(fact.note, fact.age);
      const event = await tx.event.create({
        data: {
          treeId,
          type: fact.type,
          ...(fact.title ? { title: fact.title } : {}),
          ...(fact.date ? { date: { start: fact.date } } : {}),
          ...(placeId ? { placeId } : {}),
          ...(description ? { description } : {}),
          participations: { create: participants },
        },
      });
      return event.id;
    }
    // Prédicat le plus précis qu'on puisse déduire du type de fait GEDCOM
    // pour une citation qui lui est directement rattachée (SOUR imbriqué
    // sous BIRT/DEAT/MARR/OCCU/RESI…) — à défaut, OTHER plutôt que deviner.
    function predicateForFactType(type: string): string {
      if (type === EVENT_TYPES.BIRTH) return ASSERTION_PREDICATES.BIRTH_DATE;
      if (type === EVENT_TYPES.DEATH) return ASSERTION_PREDICATES.DEATH_DATE;
      if (type === EVENT_TYPES.MARRIAGE) return ASSERTION_PREDICATES.MARRIAGE_DATE;
      if (type === EVENT_TYPES.OCCUPATION) return ASSERTION_PREDICATES.OCCUPATION;
      if (type === EVENT_TYPES.RESIDENCE) return ASSERTION_PREDICATES.RESIDENCE;
      return ASSERTION_PREDICATES.OTHER;
    }
    // Libellé de ce que la citation vient appuyer, pour l'assertion : la date
    // du fait si elle est connue (le plus informatif), sinon son lieu ou son
    // titre, sinon un intitulé générique.
    function assertionValueForFact(
      fact: { title?: string; date?: DateValue; place?: string },
      fallback: string,
    ): string {
      return (fact.date ? formatDateValue(fact.date) : undefined) ?? fact.place ?? fact.title ?? fallback;
    }

    // Sources GEDCOM (enregistrements `SOUR` de premier niveau) : créées une
    // fois pour tout l'import, puis référencées ci-dessous par les citations
    // de chaque personne/famille via leur xref d'origine.
    const allSourceSlugs = new Set(
      (await tx.source.findMany({ select: { slug: true } })).map((s) => s.slug),
    );
    const sourceIdByXref = new Map<string, string>();
    for (const source of parsed!.sources) {
      const title = source.title || `Source importée ${source.xref}`;
      const slug = await uniqueSlug(slugify(title) || "source", async (candidate) => {
        return allSourceSlugs.has(candidate);
      });
      allSourceSlugs.add(slug);
      const created = await tx.source.create({
        data: {
          treeId,
          title,
          slug,
          type: SOURCE_TYPES.OTHER,
          ...(source.author ? { repository: source.author } : {}),
        },
      });
      sourceIdByXref.set(source.xref, created.id);
    }

    // GEDCOM QUAY (0-3, fiabilité déclarée par le logiciel source) se
    // transpose directement sur notre échelle de confiance.
    function qualityToConfidence(quality: number | undefined): string {
      if (quality === 3) return ASSERTION_CONFIDENCE.HIGH;
      if (quality === 2) return ASSERTION_CONFIDENCE.MEDIUM;
      if (quality === 0 || quality === 1) return ASSERTION_CONFIDENCE.LOW;
      return ASSERTION_CONFIDENCE.UNKNOWN;
    }
    async function createCitations(
      citations: { sourceXref: string; page?: string; quality?: number }[],
      subjects: { personId: string; value: string }[],
      options?: { eventId?: string; predicate?: string },
    ) {
      if (subjects.length === 0) return;
      // Une citation directement rattachée à un fait précis (SOUR imbriqué
      // sous BIRT/DEAT/MARR/OCCU/RESI…) donne un prédicat et un `eventId`
      // fiables ; une citation posée au niveau de la personne/famille (sans
      // fait précis) reste au prédicat générique OTHER.
      const predicate = options?.predicate ?? ASSERTION_PREDICATES.OTHER;
      for (const citation of citations) {
        const sourceId = sourceIdByXref.get(citation.sourceXref);
        if (!sourceId) continue;
        const created = await tx.citation.create({
          data: { sourceId, location: citation.page ?? "(non précisé)" },
        });
        for (const subject of subjects) {
          await tx.assertion.create({
            data: {
              treeId,
              subjectId: subject.personId,
              predicate,
              value: subject.value,
              sourceId,
              citationId: created.id,
              ...(options?.eventId ? { eventId: options.eventId } : {}),
              confidence: qualityToConfidence(citation.quality),
            },
          });
        }
      }
    }
    let processed = 0;
    for (const person of parsed!.persons) {
      const name = createName({
        givenNames: person.givenNames,
        surnameParts: person.surnameParts,
      });
      const duplicate = existingNormalized.get(name.normalized);
      if (duplicate) {
        // proposé, jamais fusionné automatiquement : la personne existante
        // n'est pas modifiée, mais ses relations (issues du fichier importé)
        // doivent quand même pouvoir s'accrocher à elle par xref.
        personIdByXref.set(person.xref, duplicate.id);
        processed += 1;
        send({ type: "progress", done: processed, total });
        continue;
      }

      const slug = await uniqueSlug(slugify(name.displayForm) || "personne", async (candidate) => {
        return allSlugs.has(candidate);
      });
      allSlugs.add(slug);

      const created = await tx.person.create({
        data: {
          name: serializeName(name),
          slug,
          gender: person.gender,
          memberships: { create: [{ treeId }] },
        },
      });
      createdPersonIds.push(created.id);
      personIdByXref.set(person.xref, created.id);
      // Ne PAS ajouter cette personne à `existingNormalized` : cette carte ne
      // doit servir qu'à proposer des doublons avec l'arbre existant (avant
      // import). Deux INDI du même fichier GEDCOM sont deux individus
      // distincts par construction (xref différents) même s'ils portent le
      // même nom (cas fréquent : un fils portant le prénom de son père) —
      // les fusionner ferait qu'une famille où l'un est parent de l'autre
      // pointerait vers une seule et même personne en base, ce qui viole la
      // contrainte d'unicité d'une relation (PARENT et CHILD identiques).

      if (person.birthDate || person.birthPlace) {
        const placeId = await resolvePlaceId(person.birthPlace);
        const event = await tx.event.create({
          data: {
            treeId,
            type: EVENT_TYPES.BIRTH,
            ...(person.birthDate ? { date: { start: person.birthDate } } : {}),
            ...(placeId ? { placeId } : {}),
            participations: { create: [{ personId: created.id, role: EVENT_ROLES.PRIMARY }] },
          },
        });
        await createCitations(
          person.birthCitations,
          [{ personId: created.id, value: assertionValueForFact({ date: person.birthDate, place: person.birthPlace }, name.displayForm) }],
          { eventId: event.id, predicate: ASSERTION_PREDICATES.BIRTH_DATE },
        );
      }
      if (person.deathDate || person.deathPlace || person.deathCause || person.deathAge) {
        const placeId = await resolvePlaceId(person.deathPlace);
        const description = descriptionWithAge(person.deathCause, person.deathAge);
        const event = await tx.event.create({
          data: {
            treeId,
            type: EVENT_TYPES.DEATH,
            ...(person.deathDate ? { date: { start: person.deathDate } } : {}),
            ...(placeId ? { placeId } : {}),
            ...(description ? { description } : {}),
            participations: { create: [{ personId: created.id, role: EVENT_ROLES.PRIMARY }] },
          },
        });
        await createCitations(
          person.deathCitations,
          [{ personId: created.id, value: assertionValueForFact({ date: person.deathDate, place: person.deathPlace }, name.displayForm) }],
          { eventId: event.id, predicate: ASSERTION_PREDICATES.DEATH_DATE },
        );
      }
      for (const fact of person.facts) {
        const eventId = await createFactEvent(fact, [{ personId: created.id, role: EVENT_ROLES.PRIMARY }]);
        await createCitations(
          fact.citations,
          [{ personId: created.id, value: assertionValueForFact(fact, name.displayForm) }],
          { eventId, predicate: predicateForFactType(fact.type) },
        );
      }
      await createCitations(person.citations, [{ personId: created.id, value: name.displayForm }], {
        predicate: ASSERTION_PREDICATES.NAME,
      });
      processed += 1;
      send({ type: "progress", done: processed, total });
    }

    // Relations (unions + liens parent-enfant) issues des familles GEDCOM —
    // un lien PARENT_CHILD distinct par (parent, enfant), comme le fait
    // l'import CLI (`scripts/sample-lib.cjs`), pour que le moteur de rendu
    // généalogique (qui regroupe les parents d'un enfant à partir de ses
    // relations PARENT_CHILD, voir `buildGenealogyForest`) reconstitue
    // correctement les familles.
    if (isGedcom) {
      for (const family of parsed!.families) {
        const husbandId = family.husband ? personIdByXref.get(family.husband) : undefined;
        const wifeId = family.wife ? personIdByXref.get(family.wife) : undefined;
        const childIds = family.children
          .map((xref) => personIdByXref.get(xref))
          .filter((id): id is string => Boolean(id));

        // `husbandId === wifeId` (ou parent/enfant confondus ci-dessous) peut
        // arriver si un doublon proposé associe deux xref différents à la
        // même personne existante : créer la relation violerait alors
        // l'unicité (participant en double) — on l'ignore plutôt que de
        // faire échouer tout l'import.
        if (husbandId && wifeId && husbandId !== wifeId) {
          await tx.relation.create({
            data: {
              treeId,
              type: "UNION",
              certainty: "HIGH",
              participations: {
                create: [
                  { personId: husbandId, role: "SPOUSE", sequence: 1 },
                  { personId: wifeId, role: "SPOUSE", sequence: 2 },
                ],
              },
            },
          });
        }

        const parentIds = [husbandId, wifeId].filter((id): id is string => Boolean(id));
        for (const childId of childIds) {
          for (const parentId of parentIds) {
            if (parentId === childId) continue;
            await tx.relation.create({
              data: {
                treeId,
                type: "PARENT_CHILD",
                certainty: "HIGH",
                participations: {
                  create: [
                    { personId: parentId, role: "PARENT" },
                    { personId: childId, role: "CHILD" },
                  ],
                },
              },
            });
          }
        }

        const spouseCandidates: ({ personId: string; role: string } | null)[] = [
          husbandId ? { personId: husbandId, role: EVENT_ROLES.SPOUSE } : null,
          wifeId && wifeId !== husbandId ? { personId: wifeId, role: EVENT_ROLES.SPOUSE } : null,
        ];
        const spouseParticipants = spouseCandidates.filter(
          (p): p is { personId: string; role: string } => p !== null,
        );
        for (const fact of family.facts) {
          const eventId = await createFactEvent(fact, spouseParticipants);
          await createCitations(
            fact.citations,
            spouseParticipants.map((p) => ({
              personId: p.personId,
              value: assertionValueForFact(fact, "Acte lié à cette union"),
            })),
            { eventId, predicate: predicateForFactType(fact.type) },
          );
        }
        await createCitations(
          family.citations,
          spouseParticipants.map((p) => ({ personId: p.personId, value: "Acte lié à cette union" })),
        );

        processed += 1;
        send({ type: "progress", done: processed, total });
      }
    }

    const importRecord = await tx.import.create({
      data: {
        treeId,
        sourceFile,
        importedBy: userId,
        importerVersion: "0.9.0",
        mappingVersion: "1",
        status: "CONFIRMED",
        createdPersonIds,
      },
    });

    if (createdPersonIds.length > 0) {
      await recordChange(
        {
          treeId,
          objectType: OBJECT_TYPES.PERSON,
          objectId: importRecord.id,
          action: CHANGE_ACTIONS.CREATE,
          actor: userId,
          newValue: { createdPersonIds },
          reason: "Import",
        },
        tx,
      );
    }

    return {
      id: importRecord.id,
      created: createdPersonIds.length,
      skippedDuplicates: preview.length - createdPersonIds.length,
      unhandled: parsed!.unhandled,
    };
  }
}
