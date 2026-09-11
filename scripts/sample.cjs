// Import de tous les fichiers GEDCOM du dossier sample/ en base.
// Usage : npm run sample
//         npm run sample -- Swale.ged   (un seul fichier, filtre insensible à la casse)
// Optimisé : tous les inserts via createMany (groupés), en une seule
// transaction par fichier pour éviter les verrous SQLite et la lenteur.
require("dotenv/config");

const { readdirSync } = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { prisma, hashPassword, slugify, makeName, parseGedcom, readGedcomText, purge } = require("./sample-lib.cjs");

// ---------- Import d'un fichier ----------

async function importFile(filePath, userId) {
  const fileName = path.basename(filePath, ".ged");
  const content = readGedcomText(filePath);
  const parsed = parseGedcom(content);

  console.log(`\n=== ${fileName} : ${parsed.persons.length} personnes, ${parsed.families.length} familles ===`);

  // Personnes : construire toutes les lignes en mémoire (ids générés)
  const personRows = [];
  const membershipRows = [];
  const eventRows = [];
  const eventParticipationRows = [];
  const personByXref = new Map();
  const slugSeen = new Set();
  let nameless = 0;

  for (const p of parsed.persons) {
    const name = makeName({ givenNames: p.givenNames, surnameParts: p.surnameParts });
    if (!name.displayForm) {
      nameless += 1;
      continue;
    }
    const base = (slugify(name.displayForm) || "personne").slice(0, 40);
    const xrefPart = p.xref.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 20) || "p";
    let slug = `${slugify(fileName).slice(0, 14)}-${base}-${xrefPart}`;
    if (slugSeen.has(slug)) slug = `${slug}-${slugSeen.size}`;
    slugSeen.add(slug);

    const personId = randomUUID();
    personRows.push({ id: personId, name, slug, gender: p.gender });
    membershipRows.push({ treeId: "__TREE__", personId });
    personByXref.set(p.xref, { id: personId, slug });

    if (p.birthYear) {
      const eventId = randomUUID();
      eventRows.push({ id: eventId, treeId: "__TREE__", type: "BIRTH", date: { start: { year: p.birthYear } } });
      eventParticipationRows.push({ eventId, personId, role: "PRIMARY" });
    }
    if (p.deathYear) {
      const eventId = randomUUID();
      eventRows.push({ id: eventId, treeId: "__TREE__", type: "DEATH", date: { start: { year: p.deathYear } } });
      eventParticipationRows.push({ eventId, personId, role: "PRIMARY" });
    }
  }

  // Relations : construire toutes les lignes en mémoire
  const relationRows = [];
  const relationParticipationRows = [];
  let unions = 0;
  let parentChild = 0;

  for (const fam of parsed.families) {
    const husband = fam.husband ? personByXref.get(fam.husband) : undefined;
    const wife = fam.wife ? personByXref.get(fam.wife) : undefined;
    const children = (fam.children || []).map((x) => personByXref.get(x)).filter(Boolean);

    if (husband && wife) {
      const relId = randomUUID();
      relationRows.push({ id: relId, treeId: "__TREE__", type: "UNION", certainty: "HIGH" });
      relationParticipationRows.push(
        { relationId: relId, personId: husband.id, role: "SPOUSE", sequence: 1 },
        { relationId: relId, personId: wife.id, role: "SPOUSE", sequence: 2 },
      );
      unions += 1;
      for (const child of children) {
        for (const parent of [husband, wife]) {
          const relId = randomUUID();
          relationRows.push({ id: relId, treeId: "__TREE__", type: "PARENT_CHILD", certainty: "HIGH" });
          relationParticipationRows.push(
            { relationId: relId, personId: parent.id, role: "PARENT", sequence: null },
            { relationId: relId, personId: child.id, role: "CHILD", sequence: null },
          );
        }
        parentChild += 2;
      }
    } else if (children.length > 0 && (husband || wife)) {
      const parent = husband || wife;
      for (const child of children) {
        const relId = randomUUID();
        relationRows.push({ id: relId, treeId: "__TREE__", type: "PARENT_CHILD", certainty: "HIGH" });
        relationParticipationRows.push(
          { relationId: relId, personId: parent.id, role: "PARENT", sequence: null },
          { relationId: relId, personId: child.id, role: "CHILD", sequence: null },
        );
        parentChild += 1;
      }
    }
  }

  // Une transaction par fichier : arbre (compte unique), puis createMany groupés
  const filePrefix = slugify(fileName).slice(0, 14) || "ged";
  const treeName = fileName.replace(/[-_.]/g, " ").trim() || "Arbre importé";

  const result = await prisma.$transaction(async (tx) => {
    const tree = await tx.tree.create({
      data: {
        name: treeName,
        slug: `${slugify(treeName)}-${Date.now().toString(36)}`,
        treeMembers: { create: [{ userId, role: "OWNER" }] },
      },
    });

    const treeId = tree.id;

    if (personRows.length > 0) {
      await tx.person.createMany({
        data: personRows.map((r) => ({ id: r.id, name: r.name, slug: r.slug, gender: r.gender })),
      });
      await tx.membership.createMany({
        data: membershipRows.map((r) => ({ treeId, personId: r.personId })),
      });
    }

    if (eventRows.length > 0) {
      await tx.event.createMany({
        data: eventRows.map((r) => ({ id: r.id, treeId, type: r.type, date: r.date })),
      });
      await tx.eventParticipation.createMany({
        data: eventParticipationRows.map((r) => ({
          eventId: r.eventId,
          personId: r.personId,
          role: r.role,
        })),
      });
    }

    if (relationRows.length > 0) {
      await tx.relation.createMany({
        data: relationRows.map((r) => ({ id: r.id, treeId, type: r.type, certainty: r.certainty })),
      });
      await tx.relationParticipation.createMany({
        data: relationParticipationRows.map((r) => ({
          relationId: r.relationId,
          personId: r.personId,
          role: r.role,
          sequence: r.sequence,
        })),
      });
    }

    return { treeId };
  });

  console.log(`  → ${personRows.length} personnes, ${unions} unions, ${parentChild} liens parent-enfant`);
  if (nameless > 0) console.log(`  ⚠ ${nameless} entrées sans nom ignorées`);

  return { file: fileName, personsCreated: personRows.length, unions, parentChild };
}

// ---------- Main ----------

async function main() {
  await purge();
  console.log("Base purgée.");

  const dir = path.resolve(process.cwd(), "sample");
  let files = readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".ged"));

  const filter = process.argv[2];
  if (filter) {
    // Comparaison exacte (insensible à la casse, extension .ged optionnelle) :
    // plusieurs fichiers du dossier partagent "swale" en sous-chaîne
    // (jswale-*.ged, SwalesZhaoFamilyTree.ged…), une correspondance partielle
    // en sélectionnerait donc plusieurs par erreur.
    const wanted = filter.toLowerCase().endsWith(".ged")
      ? filter.toLowerCase()
      : `${filter.toLowerCase()}.ged`;
    files = files.filter((f) => f.toLowerCase() === wanted);
    if (files.length === 0) {
      console.log(`Aucun fichier .ged ne correspond exactement à « ${filter} » dans sample/`);
      return;
    }
  }

  if (files.length === 0) {
    console.log("Aucun fichier .ged dans sample/");
    return;
  }

  // Un compte unique auquel tous les arbres sample sont rattachés.
  const user = await prisma.user.create({
    data: {
      email: "sample@exemple.fr",
      passwordHash: hashPassword("sample-1234"),
      displayName: "Arbres d'exemple",
    },
  });
  console.log("Compte unique : sample@exemple.fr / sample-1234");

  console.log(`${files.length} fichier(s) GEDCOM trouvé(s) dans sample/`);

  const summary = [];
  for (const file of files) {
    try {
      const result = await importFile(path.join(dir, file), user.id);
      summary.push(result);
    } catch (error) {
      console.error(`  ✗ Erreur sur ${file} :`, error.message);
      summary.push({ file, error: error.message });
    }
  }

  console.log("\n=== Résumé ===");
  for (const s of summary) {
    if (s.error) console.log(`${s.file} : ERREUR → ${s.error}`);
    else console.log(`${s.file} : ${s.personsCreated} personnes / ${s.unions} unions / ${s.parentChild} liens`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());