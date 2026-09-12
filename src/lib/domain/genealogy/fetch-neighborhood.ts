// Chargement borné de l'arbre généalogique (itération 15) : pour les grands
// arbres, on ne charge au départ que quelques générations (n-2/n+2) autour
// d'une personne centrale, le reste étant chargé de façon asynchrone au clic
// (voir `computeBoundaryFlags`). Parcours en largeur par paliers de
// génération, une petite requête Prisma par palier plutôt qu'un chargement
// complet de l'arbre.

import { prisma } from "@/lib/db/prisma";
import { parseName } from "@/lib/domain/names/persist";
import { extractEventYears } from "@/lib/domain/persons/event-years";
import { RELATION_ROLES, RELATION_TYPES } from "@/lib/domain/relations/relation";
import { computeBoundaryFlags, boundaryFlagsToRecord, type BoundaryFlags } from "./neighborhood";
import type { GenealogyPerson, GenealogyRelation } from "./tree";

export const DEFAULT_ANCESTOR_DEPTH = 2;
export const DEFAULT_DESCENDANT_DEPTH = 2;
export const MAX_DEPTH = 6;

export type GenealogyNeighborhood = {
  centerId: string | null;
  persons: GenealogyPerson[];
  relations: GenealogyRelation[];
  boundary: Record<string, BoundaryFlags>;
  /** Nombre total de personnes de l'arbre — permet au client de savoir s'il
   * reste des personnes non chargées (bouton « Afficher tout »). */
  totalPersons: number;
};

type PersonRow = {
  id: string;
  slug: string;
  name: unknown;
  gender: string;
  eventParticipations: { event: { type: string; date: unknown } }[];
};

function toGenealogyPerson(row: PersonRow): GenealogyPerson {
  const name = parseName(row.name);
  const { birthYear, deathYear } = extractEventYears(row.eventParticipations);
  return {
    id: row.id,
    slug: row.slug,
    displayForm: name.displayForm,
    givenNames: name.givenNames,
    surnameParts: name.surnameParts,
    gender: row.gender,
    birthYear,
    deathYear,
  };
}

/**
 * Détermine la personne centrale par défaut (quand aucune n'est demandée
 * explicitement) : la personne souche si elle est définie, sinon la
 * personne la plus reliée de l'arbre (la plus de participations à des
 * relations — union et parent-enfant confondues). Un simple « premier
 * membre par date de création » atterrit trop souvent sur un petit îlot
 * familial isolé dans les arbres importés en masse (GEDCOM), où l'ordre de
 * création ne reflète aucune structure généalogique. Le comptage reste une
 * agrégation SQL bon marché, pas un chargement complet de l'arbre.
 */
export async function resolveGenealogyCenter(
  treeId: string,
  rootPersonId: string | null,
): Promise<string | null> {
  if (rootPersonId) return rootPersonId;

  const mostConnected = await prisma.relationParticipation.groupBy({
    by: ["personId"],
    where: { relation: { treeId } },
    _count: { personId: true },
    orderBy: { _count: { personId: "desc" } },
    take: 1,
  });
  if (mostConnected.length > 0) return mostConnected[0].personId;

  const membership = await prisma.membership.findFirst({
    where: { treeId },
    orderBy: { createdAt: "asc" },
    select: { personId: true },
  });
  return membership?.personId ?? null;
}

type RelationRow = {
  id: string;
  type: string;
  participations: { personId: string; role: string }[];
};

/**
 * Charge le voisinage généalogique d'une personne : ses conjoints, ses
 * ancêtres jusqu'à `up` générations (avec, à CHAQUE palier de remontée, la
 * fratrie de chaque ancêtre — pas seulement celle de la personne centrale)
 * et ses descendants jusqu'à `down` générations (à travers ses conjoints).
 * Retourne aussi les indicateurs de frontière (`boundary`) pour savoir quels
 * blocs proposer à l'extension.
 */
export async function fetchGenealogyNeighborhood(
  treeId: string,
  centerId: string,
  up: number,
  down: number,
): Promise<GenealogyNeighborhood> {
  const included = new Set<string>([centerId]);
  const relationsById = new Map<string, GenealogyRelation>();

  const addRelations = (rows: RelationRow[]) => {
    for (const row of rows) {
      relationsById.set(row.id, {
        id: row.id,
        type: row.type,
        participations: row.participations.map((p) => ({
          personId: p.personId,
          role: p.role,
        })),
      });
    }
  };

  async function relationsTouching(personIds: string[]): Promise<RelationRow[]> {
    if (personIds.length === 0) return [];
    return prisma.relation.findMany({
      where: { treeId, participations: { some: { personId: { in: personIds } } } },
      include: { participations: true },
    });
  }

  // Ajoute les conjoints (relations UNION) des personnes données ; retourne
  // les identifiants des conjoints nouvellement inclus.
  async function expandSpouses(personIds: string[]): Promise<string[]> {
    const rows = await relationsTouching(personIds);
    const unions = rows.filter((r) => r.type === RELATION_TYPES.UNION);
    addRelations(unions);
    const newSpouseIds: string[] = [];
    for (const relation of unions) {
      for (const p of relation.participations) {
        if (!included.has(p.personId)) {
          included.add(p.personId);
          newSpouseIds.push(p.personId);
        }
      }
    }
    return newSpouseIds;
  }

  const centerSpouses = await expandSpouses([centerId]);

  // Remontée : parents, grands-parents… À CHAQUE palier, la fratrie des
  // personnes de ce palier (les autres enfants des mêmes parents) est
  // incluse — pas seulement celle de `centerId` (premier palier) : sans
  // quoi, un ancêtre plus haut dans la lignée (ex. le père de `centerId`)
  // n'affichait jamais ses propres frères et sœurs tant que l'utilisateur ne
  // cliquait pas explicitement sur « Afficher les descendants » de SES
  // parents à lui — ni le bouton de bascule fratrie, dont l'éligibilité
  // dépend justement des relations chargées (voir `siblingGroups` dans
  // `tree.ts`).
  let upFrontier = [centerId];
  for (let level = 1; level <= up && upFrontier.length > 0; level += 1) {
    const rows = await relationsTouching(upFrontier);
    const parentChildRows = rows.filter(
      (r) =>
        r.type === RELATION_TYPES.PARENT_CHILD &&
        r.participations.some(
          (p) => p.role === RELATION_ROLES.CHILD && upFrontier.includes(p.personId),
        ),
    );
    addRelations(parentChildRows);

    const newParents: string[] = [];
    for (const relation of parentChildRows) {
      for (const p of relation.participations) {
        if (p.role === RELATION_ROLES.PARENT && !included.has(p.personId)) {
          included.add(p.personId);
          newParents.push(p.personId);
        }
      }
    }

    if (newParents.length > 0) {
      // Fratrie des personnes de ce palier : les autres enfants des mêmes
      // parents, qui peuvent être portés par des relations PARENT_CHILD
      // distinctes (une relation par enfant est la représentation habituelle
      // du domaine).
      const siblingRows = await relationsTouching(newParents);
      const siblingParentChildRows = siblingRows.filter(
        (r) =>
          r.type === RELATION_TYPES.PARENT_CHILD &&
          r.participations.some(
            (p) => p.role === RELATION_ROLES.PARENT && newParents.includes(p.personId),
          ),
      );
      addRelations(siblingParentChildRows);
      for (const relation of siblingParentChildRows) {
        for (const p of relation.participations) {
          if (p.role === RELATION_ROLES.CHILD && !included.has(p.personId)) {
            included.add(p.personId);
          }
        }
      }
    }

    await expandSpouses(newParents);
    upFrontier = newParents;
  }

  // Descente : enfants, petits-enfants… à travers chaque couple.
  let downFrontier = [centerId, ...centerSpouses];
  for (let level = 1; level <= down && downFrontier.length > 0; level += 1) {
    const rows = await relationsTouching(downFrontier);
    const parentChildRows = rows.filter(
      (r) =>
        r.type === RELATION_TYPES.PARENT_CHILD &&
        r.participations.some(
          (p) => p.role === RELATION_ROLES.PARENT && downFrontier.includes(p.personId),
        ),
    );
    addRelations(parentChildRows);

    const newChildren: string[] = [];
    for (const relation of parentChildRows) {
      for (const p of relation.participations) {
        if (p.role === RELATION_ROLES.CHILD && !included.has(p.personId)) {
          included.add(p.personId);
          newChildren.push(p.personId);
        }
      }
    }

    const newChildSpouses = await expandSpouses(newChildren);
    downFrontier = [...newChildren, ...newChildSpouses];
  }

  const includedIds = [...included];

  const [personRows, totalPersons] = await Promise.all([
    prisma.person.findMany({
      where: { id: { in: includedIds }, status: "ACTIVE" },
      include: { eventParticipations: { include: { event: true } } },
    }),
    prisma.membership.count({ where: { treeId, person: { status: "ACTIVE" } } }),
  ]);
  const persons: GenealogyPerson[] = personRows.map(toGenealogyPerson);

  // Requête finale, indépendante du parcours ci-dessus : détermine si des
  // relations parent-enfant référencent des personnes hors de la fenêtre
  // chargée, pour chaque personne incluse (pas seulement celles en bordure
  // stricte — un conjoint ajouté tardivement peut lui aussi avoir des
  // ascendants/descendants non chargés). Ces relations ne sont PAS ajoutées
  // à `relationsById` : certaines référencent des personnes absentes de
  // `persons`, ce qui casserait la construction de la forêt côté client.
  const boundaryRows = await prisma.relation.findMany({
    where: {
      treeId,
      type: RELATION_TYPES.PARENT_CHILD,
      participations: { some: { personId: { in: includedIds } } },
    },
    include: { participations: true },
  });
  const boundaryRelations: GenealogyRelation[] = boundaryRows.map((row) => ({
    id: row.id,
    type: row.type,
    participations: row.participations.map((p) => ({
      personId: p.personId,
      role: p.role,
    })),
  }));
  const boundary = computeBoundaryFlags(includedIds, boundaryRelations);

  return {
    centerId,
    persons,
    relations: [...relationsById.values()],
    boundary: boundaryFlagsToRecord(boundary),
    totalPersons,
  };
}

/**
 * Charge l'arbre généalogique complet, sans fenêtre — utilisé par le bouton
 * « Afficher tout » (demande explicite de l'utilisateur, sur un arbre dont
 * il sait la taille raisonnable) plutôt qu'au chargement initial. Toutes
 * les personnes étant incluses, `computeBoundaryFlags` renvoie
 * naturellement des indicateurs à `false` pour tout le monde : plus aucune
 * icône d'extension ne doit s'afficher.
 */
export async function fetchEntireGenealogy(treeId: string): Promise<GenealogyNeighborhood> {
  const [personRows, relationRows] = await Promise.all([
    prisma.person.findMany({
      where: { memberships: { some: { treeId } }, status: "ACTIVE" },
      include: { eventParticipations: { include: { event: true } } },
    }),
    prisma.relation.findMany({ where: { treeId }, include: { participations: true } }),
  ]);

  const persons = personRows.map(toGenealogyPerson);
  const relations: GenealogyRelation[] = relationRows.map((row) => ({
    id: row.id,
    type: row.type,
    participations: row.participations.map((p) => ({
      personId: p.personId,
      role: p.role,
    })),
  }));
  const boundary = computeBoundaryFlags(
    persons.map((p) => p.id),
    relations.filter((r) => r.type === RELATION_TYPES.PARENT_CHILD),
  );

  return {
    centerId: null,
    persons,
    relations,
    boundary: boundaryFlagsToRecord(boundary),
    totalPersons: persons.length,
  };
}
