// Construction de la vue familiale d'un arbre à partir des relations.
// Chaque union produit un noyau familial : conjoints, enfants communs,
// et enfants d'un seul conjoint (demi-fratries).

import { RELATION_ROLES, RELATION_TYPES } from "./relation";

export type PersonRef = {
  id: string;
  slug: string;
  displayForm: string;
};

export type RelationRef = {
  id: string;
  type: string;
  certainty: string;
  participations: {
    person: PersonRef;
    role: string;
  }[];
};

export type FamilyChild = {
  child: PersonRef;
  /** ids des parents reconnus pour cet enfant (≥ 1). */
  parentIds: string[];
};

export type FamilyUnit = {
  relationId: string;
  certainty: string;
  spouses: [PersonRef, PersonRef] | null;
  /** enfants liés aux deux conjoints */
  children: PersonRef[];
  /** enfants liés à un seul conjoint : demi-fratries du couple */
  halfSiblings: {
    parentId: string;
    child: PersonRef;
  }[];
};

export function buildFamilyView(relations: RelationRef[]): FamilyUnit[] {
  const units: FamilyUnit[] = [];

  const unions = relations.filter((r) => r.type === RELATION_TYPES.UNION);
  const parentChild = relations.filter(
    (r) => r.type === RELATION_TYPES.PARENT_CHILD,
  );

  for (const union of unions) {
    const spouses = union.participations.filter(
      (p) => p.role === RELATION_ROLES.SPOUSE,
    );

    let pair: [PersonRef, PersonRef] | null = null;
    if (spouses.length === 2) {
      pair = [spouses[0].person, spouses[1].person];
    }

    const spouseIds = new Set(spouses.map((s) => s.person.id));
    const children: PersonRef[] = [];
    const halfSiblings: FamilyUnit["halfSiblings"] = [];

    for (const relation of parentChild) {
      const parent = relation.participations.find(
        (p) => p.role === RELATION_ROLES.PARENT,
      );
      const child = relation.participations.find(
        (p) => p.role === RELATION_ROLES.CHILD,
      );
      if (!parent || !child) continue;

      // l'enfant appartient à l'unité si l'un de ses parents est un conjoint
      if (spouseIds.has(parent.person.id)) {
        if (child.person.id === parent.person.id) continue;
        const inOtherSpouse = spouseIds.has(parent.person.id) &&
          spouseIds.size === 2 &&
          childHasOtherParent(parentChild, child.person.id, spouseIds, parent.person.id);

        if (inOtherSpouse) {
          children.push(child.person);
        } else {
          halfSiblings.push({ parentId: parent.person.id, child: child.person });
        }
      }
    }

    units.push({
      relationId: union.id,
      certainty: union.certainty,
      spouses: pair,
      children: dedupeByIdPersons(children),
      halfSiblings: dedupeById(halfSiblings),
    });
  }

  return units;
}

function childHasOtherParent(
  parentChild: RelationRef[],
  childId: string,
  spouseIds: Set<string>,
  thisParentId: string,
): boolean {
  for (const relation of parentChild) {
    const parent = relation.participations.find(
      (p) => p.role === RELATION_ROLES.PARENT,
    );
    const child = relation.participations.find(
      (p) => p.role === RELATION_ROLES.CHILD,
    );
    if (!parent || !child) continue;
    if (child.person.id !== childId) continue;
    if (parent.person.id === thisParentId) continue;
    if (spouseIds.has(parent.person.id)) return true;
  }
  return false;
}

function dedupeById<T extends { child: PersonRef; parentId: string }>(
  items: T[],
): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const key = `${item.parentId}:${item.child.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function dedupeByIdPersons(items: PersonRef[]): PersonRef[] {
  const seen = new Set<string>();
  const out: PersonRef[] = [];
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}