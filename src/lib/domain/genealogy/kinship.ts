// Libellé de parenté d'une personne par rapport à la « personne source » de
// l'arbre (`Tree.rootPersonId`, la même racine que la numérotation Sosa —
// voir `sosa.ts`) : « Votre père », « Votre tante », « Cousin germain »…
//
// Principe : on cherche l'ancêtre commun le plus proche entre la racine et
// la cible en comparant leurs ascendances (BFS borné à `MAX_DEPTH`
// générations, largement suffisant pour un arbre généalogique réel — une
// donnée aberrante formant une boucle ne fait donc jamais boucler le calcul,
// même garde que `computeSosaNumbers`/`buildGenealogyForest`). `A` = nombre
// de générations de la racine à cet ancêtre commun, `B` = nombre de
// générations de la cible à ce même ancêtre :
//   - A=0 : la cible est un ascendant direct de la racine (père, grand-père…)
//   - B=0 : la cible est un descendant direct de la racine (fils, petit-fils…)
//   - A=B=1 : frère/sœur · A=2,B=1 : oncle/tante · A=1,B=2 : neveu/nièce
//   - A=B : cousin(e) germain(e)/issu(e) de germain(e)/plus éloigné(e)
//   - sinon : cousin(e) « décalé(e) » de |A-B| génération(s)
// Sans ancêtre commun dans la profondeur explorée, on cherche un lien par
// alliance (si les couples `spousePairs` sont fournis), dans cet ordre :
//   1. conjoint de la racine : « Votre épouse »
//   2. parent par le sang d'un conjoint de la racine : « Votre belle-mère »,
//      « Votre beau-frère », « Cousin germain de votre épouse »…
//   3. conjoint d'un parent par le sang de la racine : « Épouse de Guy
//      Lechevallier, votre oncle »
// Aucun lien trouvé (données incomplètes) → `null` : on n'affiche rien
// plutôt qu'un libellé erroné.

import { GENDERS } from "@/lib/domain/persons/gender";
import { messages } from "@/i18n/messages";
import type { ParentChildEdge } from "./generations";

export type { ParentChildEdge };

const MAX_DEPTH = 40;

function isFemale(gender: string | undefined): boolean {
  return gender === GENDERS.FEMALE;
}

/** Ascendance d'une personne (elle-même incluse, profondeur 0) : profondeur
 * de chaque ancêtre, et pour chacun l'id de son enfant sur le chemin vers
 * `startId` (permet de retrouver l'ascendant direct à une profondeur donnée
 * sans reparcourir tout le graphe — utilisé pour l'accord de genre de
 * « Frère/Sœur de votre {ascendant} »). */
function ancestry(
  startId: string,
  parentsByChild: Map<string, string[]>,
): { depthOf: Map<string, number>; childTowardsStart: Map<string, string> } {
  const depthOf = new Map<string, number>([[startId, 0]]);
  const childTowardsStart = new Map<string, string>();
  let frontier = [startId];
  let depth = 0;
  while (frontier.length > 0 && depth < MAX_DEPTH) {
    depth += 1;
    const next: string[] = [];
    for (const id of frontier) {
      for (const parentId of parentsByChild.get(id) ?? []) {
        if (depthOf.has(parentId)) continue;
        depthOf.set(parentId, depth);
        childTowardsStart.set(parentId, id);
        next.push(parentId);
      }
    }
    frontier = next;
  }
  return { depthOf, childTowardsStart };
}

/** « Père »/« mère », « grand-père »/« grand-mère »… jusqu'à 4 générations,
 * au-delà un compte générique (le vocabulaire dédié n'est plus d'usage). */
function ascendantTerm(n: number, gender: string | undefined): string {
  const father = isFemale(gender) ? "mère" : "père";
  if (n === 1) return father;
  if (n === 2) return `grand-${father}`;
  if (n === 3) return `arrière-grand-${father}`;
  if (n === 4) return `arrière-arrière-grand-${father}`;
  return messages.trees.genealogyPanelKinshipAncestorN.replace("{n}", String(n));
}

function descendantTerm(n: number, gender: string | undefined): string {
  const child = isFemale(gender) ? "fille" : "fils";
  if (n === 1) return child;
  if (n === 2) return `petit-${child}`;
  if (n === 3) return `arrière-petit-${child}`;
  if (n === 4) return `arrière-arrière-petit-${child}`;
  return messages.trees.genealogyPanelKinshipDescendantN.replace("{n}", String(n));
}

function siblingTerm(gender: string | undefined): string {
  return isFemale(gender) ? "sœur" : "frère";
}

function auntUncleTerm(gender: string | undefined): string {
  return isFemale(gender) ? "tante" : "oncle";
}

function nephewNieceTerm(n: number, gender: string | undefined): string {
  const base = isFemale(gender) ? "nièce" : "neveu";
  if (n === 1) return base;
  if (n === 2) return `petit-${base}`;
  if (n === 3) return `arrière-petit-${base}`;
  return messages.trees.genealogyPanelKinshipDescendantOfSiblingN
    .replace("{n}", String(n))
    .replace("{sibling}", siblingTerm(gender));
}

/** « Cousin germain » (degré 1, ancêtre commun = grand-parent), « issu de
 * germain » (degré 2, arrière-grand-parent), au-delà un compte générique. */
function cousinTerm(degree: number, gender: string | undefined): string {
  const cousin = isFemale(gender) ? "cousine" : "cousin";
  if (degree === 1) return `${cousin} germain${isFemale(gender) ? "e" : ""}`;
  if (degree === 2) return `${cousin} issu${isFemale(gender) ? "e" : ""} de germain${isFemale(gender) ? "e" : ""}`;
  return messages.trees.genealogyPanelKinshipCousinDegreeN
    .replace("{cousin}", cousin)
    .replace("{degree}", String(degree + 1));
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Libellé de parenté de `targetPersonId` par rapport à `rootPersonId` (la
 * personne source de l'arbre), ou `null` si aucun lien de sang n'a pu être
 * établi (alliance, ou ancêtre commun hors de la profondeur explorée).
 */
export function computeKinshipLabel({
  rootPersonId,
  targetPersonId,
  edges,
  genderOf,
  spousePairs = [],
  nameOf,
}: {
  rootPersonId: string;
  targetPersonId: string;
  edges: ParentChildEdge[];
  genderOf: (personId: string) => string | undefined;
  /** Couples (relations UNION) de l'arbre, pour les liens par alliance. */
  spousePairs?: SpousePair[];
  /** Nom affiché d'une personne, cité dans « Épouse de {nom}, … ». */
  nameOf?: (personId: string) => string | undefined;
}): string | null {
  if (rootPersonId === targetPersonId) return null;

  const parentsByChild = new Map<string, string[]>();
  for (const { parentId, childId } of edges) {
    const list = parentsByChild.get(childId);
    if (list) list.push(parentId);
    else parentsByChild.set(childId, [parentId]);
  }

  const blood = (fromId: string, toId: string) =>
    fromId === toId ? null : bloodKinship(fromId, toId, parentsByChild, genderOf);

  const direct = blood(rootPersonId, targetPersonId);
  if (direct) return direct.label;

  const spousesOf = (personId: string) => {
    const result: string[] = [];
    for (const [a, b] of spousePairs) {
      if (a === personId && b !== personId) result.push(b);
      else if (b === personId && a !== personId) result.push(a);
    }
    return result;
  };
  const rootSpouses = spousesOf(rootPersonId);

  // 1. Conjoint de la racine.
  if (rootSpouses.includes(targetPersonId)) {
    return capitalize(`votre ${spouseTerm(genderOf(targetPersonId))}`);
  }

  // 2. Famille d'un conjoint de la racine (belle-famille).
  for (const spouseId of rootSpouses) {
    const inLaw = blood(spouseId, targetPersonId);
    if (!inLaw) continue;
    const targetGender = genderOf(targetPersonId);
    // `a` = générations du conjoint à l'ancêtre commun, `b` = de la cible :
    // (1, 0) = parent du conjoint, (1, 1) = frère/sœur du conjoint.
    if (inLaw.a === 1 && inLaw.b === 0) {
      return capitalize(`votre ${isFemale(targetGender) ? "belle-mère" : "beau-père"}`);
    }
    if (inLaw.a === 1 && inLaw.b === 1) {
      return capitalize(`votre ${isFemale(targetGender) ? "belle-sœur" : "beau-frère"}`);
    }
    return `${capitalize(stripYour(inLaw.label))} de votre ${spouseTerm(genderOf(spouseId))}`;
  }

  // 3. Conjoint d'un parent par le sang de la racine.
  for (const spouseId of spousesOf(targetPersonId)) {
    const relative = blood(rootPersonId, spouseId);
    if (!relative) continue;
    const term = capitalize(spouseTerm(genderOf(targetPersonId)));
    // Conjoint(e) d'un frère/d'une sœur : beau-frère/belle-sœur.
    if (relative.a === 1 && relative.b === 1) {
      return capitalize(
        `votre ${isFemale(genderOf(targetPersonId)) ? "belle-sœur" : "beau-frère"}`,
      );
    }
    const spouseName = nameOf?.(spouseId);
    const relation = lowerFirst(relative.label);
    return spouseName
      ? `${term} de ${spouseName}, ${relation}`
      : `${term} de ${relation.startsWith("votre ") ? relation : `votre ${relation}`}`;
  }

  return null;
}

export type SpousePair = [string, string];

function spouseTerm(gender: string | undefined): string {
  if (isFemale(gender)) return "épouse";
  if (gender === GENDERS.MALE) return "époux";
  return "conjoint(e)";
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** « Votre oncle » → « oncle » ; « Cousin germain » → « cousin germain ». */
function stripYour(label: string): string {
  return lowerFirst(label).replace(/^votre /, "");
}

/** Lien de sang entre `rootPersonId` et `targetPersonId` : libellé et
 * distances (`a`, `b`) à l'ancêtre commun le plus proche, ou `null`. */
function bloodKinship(
  rootPersonId: string,
  targetPersonId: string,
  parentsByChild: Map<string, string[]>,
  genderOf: (personId: string) => string | undefined,
): { label: string; a: number; b: number } | null {
  const root = ancestry(rootPersonId, parentsByChild);
  const target = ancestry(targetPersonId, parentsByChild);

  let common: { id: string; a: number; b: number } | null = null;
  for (const [id, b] of target.depthOf) {
    const a = root.depthOf.get(id);
    if (a === undefined) continue;
    if (!common || a + b < common.a + common.b) common = { id, a, b };
  }
  if (!common) return null;

  const { a: A, b: B } = common;
  const targetGender = genderOf(targetPersonId);

  if (A === 0) return { label: capitalize(`votre ${descendantTerm(B, targetGender)}`), a: A, b: B };
  if (B === 0) return { label: capitalize(`votre ${ascendantTerm(A, targetGender)}`), a: A, b: B };

  if (A === B) {
    if (A === 1) return { label: capitalize(`votre ${siblingTerm(targetGender)}`), a: A, b: B };
    return { label: capitalize(cousinTerm(A - 1, targetGender)), a: A, b: B };
  }

  if (A === 1) return { label: capitalize(`votre ${nephewNieceTerm(B - 1, targetGender)}`), a: A, b: B };

  if (B === 1) {
    if (A === 2) return { label: capitalize(`votre ${auntUncleTerm(targetGender)}`), a: A, b: B };
    // Ascendant de la racine, à la profondeur A-1, dont la cible est la
    // sœur/le frère — son genre à LUI détermine « grand-père »/« grand-mère »,
    // pas celui de la cible (voir `ancestry` : `childTowardsStart` remonte
    // le chemin depuis l'ancêtre commun jusqu'à ce nœud).
    const siblingOfId = root.childTowardsStart.get(common.id);
    const ascendant = ascendantTerm(A - 1, siblingOfId ? genderOf(siblingOfId) : undefined);
    return { label: capitalize(`${siblingTerm(targetGender)} de votre ${ascendant}`), a: A, b: B };
  }

  const degree = Math.min(A, B) - 1;
  const removed = Math.abs(A - B);
  return {
    label: capitalize(
      `${cousinTerm(degree, targetGender)} ${messages.trees.genealogyPanelKinshipRemoved.replace("{n}", String(removed))}`,
    ),
    a: A,
    b: B,
  };
}
