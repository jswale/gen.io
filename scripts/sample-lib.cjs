// Import de tous les fichiers GEDCOM du dossier sample/ en base.
// Usage : npm run sample
// Crée un compte + un arbre par fichier, puis importe personnes, unions,
// relations parent-enfant et événements.
// Robustesse : inserts SÉQUENTIELS (SQLite n'aime pas les écritures parallèles),
// slugs uniques globalement via préfixe de fichier + xref.

require("dotenv/config");

const { PrismaClient } = require("@prisma/client");
const { scryptSync, randomBytes } = require("node:crypto");
const { readdirSync, readFileSync } = require("node:fs");
const path = require("node:path");

const prisma = new PrismaClient();

// ---------- Helpers ----------

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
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

/**
 * Lit un fichier GEDCOM en respectant son charset déclaré (ligne `1 CHAR`).
 * La plupart des exports (MyHeritage, Geneanet…) déclarent `ANSI` — le
 * codepage Windows-1252, un encodage 8 bits, pas de l'UTF-8 : le décoder en
 * UTF-8 corrompt tout caractère accentué (é/è/à/ç…) en '�'. Les octets
 * 0xA0-0xFF de Windows-1252 coïncident avec Latin-1 (ISO-8859-1), que Node
 * sait décoder nativement ('latin1') sans dépendance supplémentaire — un
 * choix pragmatique qui couvre les caractères français usuels (ANSEL, plus
 * rare et non strictement identique, est traité de la même façon en repli).
 */
function readGedcomText(filePath) {
  const buffer = readFileSync(filePath);
  // L'en-tête GEDCOM (avant la déclaration du charset) est toujours en ASCII,
  // donc lisible sans erreur quel que soit l'encodage réel du corps.
  const header = buffer.slice(0, 2000).toString("ascii");
  const charset = /^\s*1\s+CHAR\s+(\S+)/im.exec(header)?.[1]?.toUpperCase();
  const encoding = charset === "UTF-8" || charset === "UNICODE" ? "utf-8" : "latin1";
  return buffer.toString(encoding);
}

const XREF_RE = /^@([A-Za-z0-9_]+)@$/;
const YEAR_RE = /(\d{4})/;

function parseGedcom(content) {
  const lines = content.split(/\r?\n/);
  const persons = [];
  const families = [];
  let current = null;
  let currentFamily = null;
  let dateSection = null;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split(/\s+/);
    const level = parseInt(parts[0], 10);
    if (Number.isNaN(level)) continue;

    if (level === 0) {
      current = null;
      currentFamily = null;
      dateSection = null;
      if (XREF_RE.test(parts[1] ?? "")) {
        const tag = parts[2] ?? "";
        if (tag === "INDI") {
          current = {
            xref: XREF_RE.exec(parts[1])[1],
            givenNames: [],
            surnameParts: [],
            gender: "UNKNOWN",
            birthYear: undefined,
            deathYear: undefined,
            familySpouses: [],
            familyChild: "",
          };
          persons.push(current);
        } else if (tag === "FAM") {
          currentFamily = { xref: XREF_RE.exec(parts[1])[1], children: [] };
          families.push(currentFamily);
        }
      }
      continue;
    }

    const tag = parts[1] ?? "";
    const value = parts.slice(2).join(" ").trim();

    if (current) {
      if (level === 1) {
        dateSection = null;
        if (tag === "NAME") {
          const m = /^(.*?)\s*\/(.*?)\/\s*$/.exec(value);
          if (m) {
            current.givenNames = m[1].trim() ? m[1].trim().split(/\s+/) : [];
            current.surnameParts = m[2].trim() ? m[2].trim().split(/\s+/) : [];
          } else {
            current.givenNames = value ? value.split(/\s+/) : [];
          }
        } else if (tag === "SEX") {
          if (value === "M") current.gender = "MALE";
          else if (value === "F") current.gender = "FEMALE";
        } else if (tag === "BIRT") {
          dateSection = "birth";
        } else if (tag === "DEAT") {
          dateSection = "death";
        } else if (tag === "FAMS") {
          const xref = XREF_RE.exec(value);
          if (xref) current.familySpouses.push(xref[1]);
        } else if (tag === "FAMC") {
          const xref = XREF_RE.exec(value);
          if (xref) current.familyChild = xref[1];
        }
      } else if (level === 2 && tag === "DATE" && dateSection) {
        const m = YEAR_RE.exec(value);
        if (m) {
          const year = parseInt(m[1], 10);
          if (dateSection === "birth") current.birthYear = year;
          else current.deathYear = year;
        }
      }
    } else if (currentFamily && level === 1) {
      if (tag === "HUSB") {
        const xref = XREF_RE.exec(value);
        if (xref) currentFamily.husband = xref[1];
      } else if (tag === "WIFE") {
        const xref = XREF_RE.exec(value);
        if (xref) currentFamily.wife = xref[1];
      } else if (tag === "CHIL") {
        const xref = XREF_RE.exec(value);
        if (xref) currentFamily.children.push(xref[1]);
      }
    }
  }

  return { persons, families };
}

// ---------- Purge ----------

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

module.exports = { prisma, hashPassword, slugify, makeName, parseGedcom, readGedcomText, purge, XREF_RE };