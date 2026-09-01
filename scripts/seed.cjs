// Seed d'exemple : purge la base puis crée un arbre complexe multi-générations.
// Usage : npm run seed  (lit DATABASE_URL depuis .env via dotenv)

require("dotenv/config");

const { PrismaClient } = require("@prisma/client");
const { scryptSync, randomBytes, createHash, randomUUID } = require("node:crypto");
const { mkdir, writeFile } = require("node:fs/promises");
const path = require("node:path");

const prisma = new PrismaClient();

// --- Helpers (reprise de la logique domaine, sans alias TS) ---

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function slugify(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/g, "oe")
    .replace(/Œ/g, "oe")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function normalizeForSearch(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/g, "oe")
    .replace(/Œ/g, "oe")
    .replace(/[^a-z0-9\s'-]/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function makeName({ givenNames, surnameParts, prefix, suffix, originalForm }) {
  const given = (givenNames ?? []).filter(Boolean).join(" ");
  const surname = [prefix, ...(surnameParts ?? [])].filter(Boolean).join(" ");
  const parts = [given, surname].filter(Boolean);
  const displayForm = parts.length > 0 ? parts.join(" ") : (originalForm ?? "").trim();
  return {
    givenNames: givenNames ?? [],
    surnameParts: surnameParts ?? [],
    ...(prefix ? { prefix } : {}),
    ...(suffix ? { suffix } : {}),
    ...(originalForm ? { originalForm } : {}),
    displayForm,
    normalized: normalizeForSearch(displayForm || originalForm || ""),
  };
}

function sha256(data) {
  return createHash("sha256").update(data).digest("hex");
}

async function storeMediaFile(content, filename) {
  const dir = path.resolve(process.cwd(), ".storage", "media");
  await mkdir(dir, { recursive: true });
  const bytes = Buffer.from(content, "utf-8");
  const checksum = sha256(bytes);
  const ext = path.extname(filename);
  const storageReference = `${Date.now()}-${randomUUID().slice(0, 8)}${ext}`;
  await writeFile(path.join(dir, storageReference), bytes);
  return { storageReference, checksum, size: bytes.length };
}

// --- Purge (ordre FK) ---

async function purge() {
  await prisma.activity.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.comment.deleteMany();
  await prisma.import.deleteMany();
  await prisma.media.deleteMany();
  await prisma.change.deleteMany();
  await prisma.assertion.deleteMany();
  await prisma.citation.deleteMany();
  await prisma.source.deleteMany();
  await prisma.eventParticipation.deleteMany();
  await prisma.event.deleteMany();
  await prisma.place.deleteMany();
  await prisma.relationParticipation.deleteMany();
  await prisma.relation.deleteMany();
  await prisma.membership.deleteMany();
  await prisma.person.deleteMany();
  await prisma.treeMember.deleteMany();
  await prisma.session.deleteMany();
  await prisma.tree.deleteMany();
  await prisma.user.deleteMany();
}

// --- Seed ---

async function main() {
  await purge();
  console.log("Base purgée.");

  // Compte de démonstration
  const user = await prisma.user.create({
    data: {
      email: "demo@exemple.fr",
      passwordHash: hashPassword("demo-1234"),
      displayName: "Jean-Luc Beaumont",
    },
  });
  console.log("Compte démo : demo@exemple.fr / demo-1234");

  // Arbre
  const tree = await prisma.tree.create({
    data: {
      name: "Famille Beaumont",
      slug: "famille-beaumont",
      treeMembers: { create: [{ userId: user.id, role: "OWNER" }] },
    },
  });

  // --- Lieux (hiérarchiques) ---
  const france = await prisma.place.create({ data: { treeId: tree.id, name: "France", type: "COUNTRY" } });
  const normandie = await prisma.place.create({ data: { treeId: tree.id, name: "Normandie", type: "REGION", parentPlaceId: france.id } });
  const seineMaritime = await prisma.place.create({ data: { treeId: tree.id, name: "Seine-Maritime", type: "DEPARTMENT", parentPlaceId: normandie.id } });
  const rouen = await prisma.place.create({ data: { treeId: tree.id, name: "Rouen", type: "CITY", parentPlaceId: seineMaritime.id } });
  const lyon = await prisma.place.create({ data: { treeId: tree.id, name: "Lyon", type: "CITY" } });
  const paris = await prisma.place.create({ data: { treeId: tree.id, name: "Paris", type: "CITY" } });

  // --- Personnes (ids stables pour les liens) ---
  async function person(id, { givenNames, surnameParts, prefix, suffix, originalForm, death }) {
    const name = makeName({ givenNames, surnameParts, prefix, suffix, originalForm });
    const slug = `${slugify(name.displayForm)}-${id}`;
    return prisma.person.create({
      data: {
        id,
        name,
        slug,
        memberships: { create: [{ treeId: tree.id }] },
      },
    });
  }

  // Génération 1
  const victor = await person("g1-papa", { givenNames: ["Victor"], surnameParts: ["Beaumont"], prefix: "de", originalForm: "Victor de Beaumont" });
  const madeleine = await person("g1-maman", { givenNames: ["Madeleine"], surnameParts: ["Dumoulin"] });
  // Génération 2 (union 1 + remariage)
  const marcel = await person("g2-marcel", { givenNames: ["Marcel"], surnameParts: ["Beaumont"] });
  const huguette = await person("g2-huguette", { givenNames: ["Huguette"], surnameParts: ["Leroy"] });
  const agnes = await person("g2-agnes", { givenNames: ["Agnès"], surnameParts: ["Perrin"], originalForm: "Agnès Perrin" });
  // Génération 2 côté Dumoulin (fratrie)
  const jeanne = await person("g2-jeanne", { givenNames: ["Jeanne"], surnameParts: ["Dumoulin"] });
  // Génération 3 (famille recomposée : Marcel + Huguette, puis Marcel + Agnès)
  const paul = await person("g3-paul", { givenNames: ["Paul"], surnameParts: ["Beaumont"] });
  const simone = await person("g3-simone", { givenNames: ["Simone"], surnameParts: ["Beaumont"] });
  const rene = await person("g3-rene", { givenNames: ["René"], surnameParts: ["Beaumont"] });
  const margot = await person("g3-margot", { givenNames: ["Margot"], surnameParts: ["Perrin"] });
  // Génération 4 (descendants)
  const georges = await person("g4-georges", { givenNames: ["Georges"], surnameParts: ["Beaumont"], death: 1965 });
  const cecile = await person("g4-cecile", { givenNames: ["Cécile"], surnameParts: ["Roussel"] });
  const louis = await person("g4-louis", { givenNames: ["Louis"], surnameParts: ["Beaumont"] });
  const alice = await person("g4-alice", { givenNames: ["Alice"], surnameParts: ["Beaumont"] });
  // Génération 5
  const camille = await person("g5-camille", { givenNames: ["Camille"], surnameParts: ["Beaumont"] });

  // --- Relations (unions et parenté) ---
  async function union(id, a, b, certainty = "HIGH") {
    return prisma.relation.create({
      data: {
        id,
        treeId: tree.id,
        type: "UNION",
        certainty,
        participations: {
          create: [
            { personId: a.id, role: "SPOUSE", sequence: 1 },
            { personId: b.id, role: "SPOUSE", sequence: 2 },
          ],
        },
      },
    });
  }

  async function parentChild(parent, child) {
    return prisma.relation.create({
      data: {
        treeId: tree.id,
        type: "PARENT_CHILD",
        certainty: "HIGH",
        participations: {
          create: [
            { personId: parent.id, role: "PARENT" },
            { personId: child.id, role: "CHILD" },
          ],
        },
      },
    });
  }

  // Victor & Madeleine → Marcel, Jeanne
  await union("u1", victor, madeleine);
  await parentChild(victor, marcel);
  await parentChild(madeleine, marcel);
  await parentChild(victor, jeanne);
  await parentChild(madeleine, jeanne);

  // Marcel & Huguette (1ère union) → Paul, Simone
  await union("u2", marcel, huguette);
  await parentChild(marcel, paul);
  await parentChild(huguette, paul);
  await parentChild(marcel, simone);
  await parentChild(huguette, simone);

  // Marcel & Agnès (remariage) → René, Margot
  await union("u3", marcel, agnes, "MEDIUM");
  await parentChild(marcel, rene);
  await parentChild(agnes, rene);
  await parentChild(marcel, margot);
  await parentChild(agnes, margot);

  // Paul & Cécile → Georges, Louis
  await union("u4", paul, cecile);
  await parentChild(paul, georges);
  await parentChild(cecile, georges);
  await parentChild(paul, louis);
  await parentChild(cecile, louis);

  // Louis & Alice → Camille
  await union("u5", louis, alice);
  await parentChild(louis, camille);
  await parentChild(alice, camille);

  // --- Événements ---
  async function event({ id, type, year, month, day, placeId, description, primary, spouse, witnesses }) {
    const date = year
      ? { start: { year, ...(month ? { month } : {}), ...(day ? { day } : {}) } }
      : undefined;
    return prisma.event.create({
      data: {
        id,
        treeId: tree.id,
        type,
        ...(date ? { date } : {}),
        ...(placeId ? { placeId } : {}),
        ...(description ? { description } : {}),
        participations: {
          create: [
            { personId: primary.id, role: "PRIMARY" },
            ...(spouse ? [{ personId: spouse.id, role: "SPOUSE" }] : []),
            ...(witnesses ?? []).map((w) => ({ personId: w.id, role: "WITNESS" })),
          ],
        },
      },
    });
  }

  await event({ id: "ev-victor-birth", type: "BIRTH", year: 1875, month: 3, day: 12, placeId: rouen.id, primary: victor, witnesses: [madeleine] });
  await event({ id: "ev-marcel-birth", type: "BIRTH", year: 1902, month: 7, day: 1, placeId: rouen.id, primary: marcel });
  await event({ id: "ev-marcel-occup", type: "OCCUPATION", year: 1925, placeId: rouen.id, description: "Ouvrier textile puis contremaître", primary: marcel });
  await event({ id: "ev-u1-marriage", type: "MARRIAGE", year: 1901, month: 10, day: 8, placeId: rouen.id, primary: victor, spouse: madeleine, witnesses: [jeanne] });
  await event({ id: "ev-u2-marriage", type: "MARRIAGE", year: 1924, month: 5, day: 15, placeId: rouen.id, primary: marcel, spouse: huguette });
  await event({ id: "ev-u3-marriage", type: "MARRIAGE", year: 1931, month: 2, day: 2, placeId: lyon.id, primary: marcel, spouse: agnes });
  await event({ id: "ev-marcel-death", type: "DEATH", year: 1972, month: 11, day: 3, placeId: rouen.id, primary: marcel });
  await event({ id: "ev-marcel-resid", type: "RESIDENCE", year: 1935, placeId: lyon.id, description: "Installation à Lyon après le remariage", primary: marcel, spouse: agnes });
  await event({ id: "ev-camille-birth", type: "BIRTH", year: 1955, month: 1, day: 20, placeId: paris.id, primary: camille });
  await event({ id: "ev-camille-military", type: "MILITARY", year: 1975, description: "Service militaire à Paris", primary: camille });

  // --- Sources, citations, assertions (avec contradiction) ---
  async function source(id, title, type, reference, repository) {
    return prisma.source.create({
      data: {
        id,
        treeId: tree.id,
        title,
        slug: `${slugify(title)}-${id}`,
        type,
        reference,
        repository,
      },
    });
  }

  const registreRouen = await source("src-registre", "Registre paroissial de Rouen", "REGISTRY", "GG 145", "Archives départementales de Seine-Maritime");
  const acteLyon = await source("src-acte", "Acte de naissance (Lyon)", "DOCUMENT", "2E 124", "Archives municipales de Lyon");
  const recensement = await source("src-recensement", "Recensement de Rouen 1936", "DOCUMENT", "6M 230", "Archives municipales de Rouen");
  const temoignage = await source("src-temoignage", "Témoignage de Jeanne Dumoulin", "ORAL", undefined, undefined);

  async function citation(id, sourceId, location) {
    return prisma.citation.create({ data: { id, sourceId, location } });
  }
  const citRegistre = await citation("cit-registre", registreRouen.id, "folio 12, acte n°34");
  const citActe = await citation("cit-acte", acteLyon.id, "acte n°18");

  async function assertion(subjectId, predicate, value, sourceId, citationId, confidence, notes) {
    return prisma.assertion.create({
      data: {
        treeId: tree.id,
        subjectId,
        predicate,
        value,
        sourceId,
        ...(citationId ? { citationId } : {}),
        confidence,
        ...(notes ? { notes } : {}),
      },
    });
  }

  // Date de naissance de Marcel : deux versions contradictoires conservées
  await assertion(marcel.id, "BIRTH_DATE", "1 juillet 1902", registreRouen.id, citRegistre.id, "HIGH", "Registre paroissial");
  await assertion(marcel.id, "BIRTH_DATE", "2 juillet 1902", acteLyon.id, citActe.id, "LOW", "Acte civil, orthographe douteuse");
  // Lieu de naissance
  await assertion(marcel.id, "BIRTH_PLACE", "Rouen", registreRouen.id, citRegistre.id, "HIGH");
  // Profession
  await assertion(marcel.id, "OCCUPATION", "Contremaître dans le textile", recensement.id, undefined, "MEDIUM");
  await assertion(marcel.id, "OCCUPATION", "Ouvrier textile", temoignage.id, undefined, "LOW", "Souvenir familial");
  // Décès
  await assertion(marcel.id, "DEATH_DATE", "3 novembre 1972", recensement.id, undefined, "HIGH");
  // Alice, vivante
  await assertion(alice.id, "RESIDENCE", "Paris", recensement.id, undefined, "MEDIUM");

  // --- Médias (fichiers texte simples) ---
  const photo1 = await storeMediaFile("photo de famille simulée (1910) — Victor et Madeleine", "famille-1910.jpg");
  const photo2 = await storeMediaFile("photo simulée — Marcel, Huguette et les enfants (1928)", "marcel-1928.jpg");
  const doc = await storeMediaFile("copie simulée de l'acte de naissance de Marcel", "acte-marcel.txt");

  await prisma.media.create({
    data: {
      treeId: tree.id,
      personId: marcel.id,
      type: "PHOTO",
      filename: "famille-1910.jpg",
      mimeType: "image/jpeg",
      size: photo1.size,
      checksum: photo1.checksum,
      storageReference: photo1.storageReference,
      title: "Victor et Madeleine",
      sensitivity: "NORMAL",
    },
  });
  await prisma.media.create({
    data: {
      treeId: tree.id,
      personId: marcel.id,
      type: "PHOTO",
      filename: "marcel-1928.jpg",
      mimeType: "image/jpeg",
      size: photo2.size,
      checksum: photo2.checksum,
      storageReference: photo2.storageReference,
      title: "Marcel et Huguette",
      sensitivity: "NORMAL",
    },
  });
  await prisma.media.create({
    data: {
      treeId: tree.id,
      personId: marcel.id,
      type: "SCAN",
      filename: "acte-marcel.txt",
      mimeType: "text/plain",
      size: doc.size,
      checksum: doc.checksum,
      storageReference: doc.storageReference,
      title: "Acte de naissance (copie)",
      sensitivity: "SENSITIVE",
    },
  });

  // --- Commentaires, activité, notification ---
  await prisma.comment.create({
    data: {
      treeId: tree.id,
      objectType: "PERSON",
      objectId: marcel.id,
      authorId: user.id,
      body: "L'écart d'un jour sur la naissance vient du passage au calendrier grégorien ; à clarifier.",
    },
  });
  await prisma.activity.createMany({
    data: [
      { treeId: tree.id, actorId: user.id, type: "PERSON_CREATED", objectType: "PERSON", objectId: marcel.id },
      { treeId: tree.id, actorId: user.id, type: "IMPORT_CONFIRMED", objectType: "PERSON", objectId: "import-demo" },
    ],
  });
  await prisma.notification.create({
    data: { treeId: tree.id, userId: user.id, type: "COLLABORATION", title: "Bienvenue sur l'arbre Famille Beaumont" },
  });

  // --- Historique (Changes) pour la provenance applicative ---
  await prisma.change.createMany({
    data: [
      {
        treeId: tree.id,
        objectType: "TREE",
        objectId: tree.id,
        action: "CREATE",
        actor: user.id,
        newValue: { name: "Famille Beaumont" },
      },
      {
        treeId: tree.id,
        objectType: "PERSON",
        objectId: marcel.id,
        action: "CREATE",
        actor: user.id,
        newValue: { name: makeName({ givenNames: ["Marcel"], surnameParts: ["Beaumont"] }) },
      },
      {
        treeId: tree.id,
        objectType: "PERSON",
        objectId: marcel.id,
        action: "UPDATE",
        actor: user.id,
        previousValue: { name: makeName({ givenNames: ["Marcel"], surnameParts: ["Beaumont"] }) },
        newValue: { name: makeName({ givenNames: ["Marcel"], surnameParts: ["Beaumont"], originalForm: "Marcel Beaumont" }) },
      },
    ],
  });

  // Résumé
  const counts = {
    personnes: await prisma.person.count({ where: { memberships: { some: { treeId: tree.id } } } }),
    unions: await prisma.relation.count({ where: { treeId: tree.id, type: "UNION" } }),
    evenements: await prisma.event.count({ where: { treeId: tree.id } }),
    sources: await prisma.source.count({ where: { treeId: tree.id } }),
    assertions: await prisma.assertion.count({ where: { treeId: tree.id } }),
    medias: await prisma.media.count({ where: { treeId: tree.id } }),
  };
  console.log("Arbre créé :", tree.name);
  console.log("Résumé :", JSON.stringify(counts));
  console.log("URL : http://localhost:3100/arbres/famille-beaumont");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());