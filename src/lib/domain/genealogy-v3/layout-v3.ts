// Mise en page de la forêt généalogique pour un rendu graphique (React Flow).
// À partir des familles construites par `buildGenealogyForest`, on produit :
// - des nœuds positionnés (un par personne, coordonnées absolues) ;
// - des arêtes parent → enfant : un seul tronc partagé par famille, ancré au
//   centre du couple, d'où repart une chute vers chaque enfant (jamais un
//   trait par adulte, pour éviter les traits redondants qui se chevauchent) ;
// - des arêtes "union" (lien horizontal entre deux époux).
//
// La disposition est générationnelle : chaque couple occupe une rangée, les
// parents (ancêtres) sont empilés au-dessus de chaque adulte (centrés sur
// son bloc) et les enfants sont répartis en dessous du couple.

// v3 : fork de `genealogy/layout.ts` (moteur existant, non modifié) — seule
// différence, voir `familyCoupleGap` ci-dessous : l'écart entre les deux
// membres d'un couple n'est élargi pour loger l'ascendance de l'un d'eux que
// si l'AUTRE a, LUI AUSSI, un contenu ascendant à afficher dans la même
// rangée (vrai parent connu ou boîtes d'ajout ouvertes) — sinon rien ne
// pourrait s'y chevaucher, l'élargissement était donc un espace mort. En v3,
// un conjoint hors lignée de sang n'a jamais ce bouton d'ajout (voir
// `GenealogyTree.canToggleParents`, docs/ancestry-tree-rendering-rules.md
// section 1) : ce cas — auparavant rare, seulement testé explicitement par
// l'utilisateur — devient systématique, d'où l'écart désormais visiblement
// disproportionné entre chaque conjoint et son époux/épouse par le sang
// (bug utilisateur : Jonathan Swale / Anne-Karine Simeoni, `arbre-importe-2`).
import type { GenealogyChild, GenealogyFamily, GenealogyPerson } from "./tree-v3";

export type GenealogyLayoutNode = {
  id: string;
  x: number;
  y: number;
  person: GenealogyPerson;
};

export type GenealogyLayoutEdge = {
  id: string;
  source: string;
  target: string;
  kind: "union" | "child";
  /**
   * Ancre du tronc partagé (uniquement pour kind "child") : un seul trait
   * descend du centre du couple (ou du parent seul) jusqu'à un palier
   * horizontal commun (`busY`), d'où repart une chute verticale vers chaque
   * enfant — un seul lien par enfant, pas un par adulte, pour éviter les
   * traits redondants qui se chevauchent (rendu façon organigramme).
   */
  trunk?: {
    x: number;
    bottomY: number;
    busY: number;
    /** Vrai quand `bottomY` tombe exactement sur le lien d'union (couple
     * entier, tronc remontant jusqu'à cette hauteur — voir
     * `unionAnchorBottomY`) : sert à afficher un rond à cette jonction,
     * marquant visuellement où le tronc partagé se détache du lien d'union
     * (demande utilisateur) — absent quand le tronc part du bas d'une carte
     * (parent seul, ou enfant scindé sur un seul parent réel), où il n'y a
     * pas de lien d'union à rejoindre à cet endroit précis. */
    touchesUnionLine: boolean;
  };
  /** Clé de la famille parente (uniquement pour kind "child") — sert à
   * `resolveBusTrunkCollisions` pour distinguer un palier partagé par de
   * VRAIS frères et sœurs (même famille, jamais décalé entre eux) d'un
   * chevauchement fortuit entre deux troncs de familles INDÉPENDANTES situés
   * au même palier (à décaler l'un de l'autre). */
  familyKey?: string;
};

export type GenealogyLayout = {
  nodes: GenealogyLayoutNode[];
  edges: GenealogyLayoutEdge[];
};

/** Largeur d'un bloc personne (px). */
export const NODE_WIDTH = 100;
/** Hauteur d'un bloc personne (px). */
export const NODE_HEIGHT = 140;
/** Écart horizontal minimal entre les deux blocs d'un couple (px). */
const COUPLE_GAP = 28;
/** Écart horizontal entre deux sous-arbres frères (px). */
const SIBLING_GAP = 48;
/** Écart vertical entre deux générations (px). Doit rester synchronisé
 * avec `--genealogy-generation-whitespace` (`globals.css`, = cette valeur
 * moins `NODE_HEIGHT`) : cet interligne est aussi utilisé pour placer les
 * boîtes « Ajouter le père/la mère » à la même distance qu'un vrai
 * ascendant (`.genealogy-add-parents-row`/`-trunk`), plutôt qu'un écart
 * fixe indépendant. */
const GENERATION_GAP = 220;
/** Marge entre deux colonnes d'ancêtres voisines (px). */
const ANCESTOR_MARGIN = 28;
/** Largeur des deux boîtes « Ajouter le père »/« Ajouter la mère » côte à
 * côte (voir `GenealogyTree.genealogy-add-parents-row`), pour un adulte sans
 * aucun parent connu ni restant à charger : traitée comme une ascendance
 * virtuelle par `layoutFamily` (même mécanisme d'écartement du couple que
 * pour une vraie famille de parents, voir `ancestorCoupleWidth`) — sans
 * quoi deux conjoints ouvrant chacun leurs boîtes se chevauchent (l'écart
 * par défaut entre deux époux, `COUPLE_GAP`, est bien plus étroit que deux
 * fois cette largeur). Doit rester synchronisée avec le CSS (deux boîtes de
 * `NODE_WIDTH` + un écart de 12px). */
const ADD_PARENTS_ROW_WIDTH = NODE_WIDTH * 2 + 12;

type FamLayout = {
  nodes: GenealogyLayoutNode[];
  edges: GenealogyLayoutEdge[];
  width: number;
  height: number;
  /** Abscisse minimale des nœuds de ce layout (repère local à l'appel qui
   * l'a produit). Une famille sans ascendants est symétrique autour de son
   * propre `centerX` (`minX === -width/2`), mais une famille dont les
   * ascendants ont dû être décalés (fratrie large côté ascendant, voir
   * `childCenterOffset`) ne l'est plus : ses ascendants peuvent déborder
   * bien plus d'un côté que de l'autre. Nécessaire pour repositionner
   * correctement un tel layout dans la fratrie d'une autre famille (voir
   * `shift`, appelé avec ce décalage plutôt qu'un centrage symétrique). */
  minX: number;
};

/**
 * Construit l'arête « tronc partagé » d'un lien parent(s) → enfant : un seul
 * trait par enfant (jamais un par adulte), ancré au centre du couple.
 *
 * `busY` (facultatif) : palier horizontal explicite — sinon le milieu entre
 * `bottomY` et `targetTopY` (comportement historique). Nécessaire pour
 * distinguer visuellement deux troncs qui partagent la même génération mais
 * pas les mêmes parents réels (voir `BUS_STAGGER` dans `layoutFamily`) : au
 * même palier, leurs segments horizontaux se chevauchent et se confondent en
 * une seule ligne à l'écran, laissant croire à tort que tous les enfants
 * partagent les deux mêmes parents.
 */
function childTrunkEdge(
  familyKey: string,
  sourceId: string,
  targetId: string,
  x: number,
  bottomY: number,
  targetTopY: number,
  touchesUnionLine: boolean,
  busY?: number,
): GenealogyLayoutEdge {
  return {
    id: `child:${familyKey}:${targetId}`,
    source: sourceId,
    target: targetId,
    kind: "child",
    trunk: { x, bottomY, busY: busY ?? (bottomY + targetTopY) / 2, touchesUnionLine },
    familyKey,
  };
}

/** Écart vertical (px) entre les paliers de deux troncs distincts partageant
 * la même génération d'enfants (voir `childTrunkEdge`) — assez pour que
 * leurs segments horizontaux ne se superposent jamais à l'écran. */
const BUS_STAGGER = 16;

/**
 * Décale tous les nœuds d'un layout (pour le placer puis le fusionner). Les
 * arêtes "child" portent une ancre de tronc en coordonnées absolues
 * (calculée dans le repère local de l'appel récursif d'origine) : elle doit
 * être décalée elle aussi, sans quoi le tronc reste ancré à son ancienne
 * position tandis que les nœuds (et donc les extrémités réelles du lien)
 * se déplacent — le trait rendu se détache alors de ses blocs, ce qui le
 * rend quasi invisible pour les ascendants à deux générations ou plus.
 */
function shift(layout: FamLayout, dx: number, dy: number): FamLayout {
  return {
    nodes: layout.nodes.map((node) => ({
      ...node,
      x: nextNodePosition(node.x + dx),
      y: nextNodePosition(node.y + dy),
    })),
    edges: layout.edges.map((edge) =>
      edge.trunk
        ? {
            ...edge,
            trunk: {
              x: nextNodePosition(edge.trunk.x + dx),
              bottomY: nextNodePosition(edge.trunk.bottomY + dy),
              busY: nextNodePosition(edge.trunk.busY + dy),
              touchesUnionLine: edge.trunk.touchesUnionLine,
            },
          }
        : edge,
    ),
    width: layout.width,
    height: layout.height,
    minX: layout.minX + dx,
  };
}

/** Arrondit une position pour stabiliser le rendu. */
function nextNodePosition(value: number): number {
  return Math.round(value);
}

/** Largeur d'un couple (une personne = bloc seul). */
function coupleWidth(adultCount: number, coupleGap: number): number {
  if (adultCount <= 1) return NODE_WIDTH;
  return adultCount * NODE_WIDTH + (adultCount - 1) * coupleGap;
}

/**
 * Écart entre les deux époux d'une famille, élargi si besoin pour que les
 * ascendances respectives de chacun (vraie famille de parents dans
 * `family.parents`, ou boîtes d'ajout virtuelles via `addParentsFor`) ne se
 * chevauchent pas entre elles. Factorisé pour être réutilisé à la fois par
 * `layoutFamily` (élargissement de SON PROPRE `coupleGap` interne) et par
 * `ancestorHalfWidth` (estimation de la largeur d'une famille ascendante
 * AVANT de la placer, pour l'écarter d'une famille ascendante voisine —
 * voir le chevauchement Gerard/Patrick constaté par l'utilisateur).
 */
function familyCoupleGap(family: GenealogyFamily, addParentsFor?: ReadonlySet<string>): number {
  if (family.adults.length !== 2) return COUPLE_GAP;
  // v3 : l'élargissement ci-dessous n'a de raison d'être que si les DEUX
  // conjoints ont un contenu ascendant à afficher dans la même rangée (vraie
  // famille de parents dans `family.parents`, ou boîtes d'ajout ouvertes via
  // `addParentsFor`) — deux rangées adjacentes qui pourraient réellement se
  // chevaucher. Un conjoint sans AUCUN des deux n'a rien à cette rangée : rien
  // n'y chevauche jamais son propre bloc (rangées différentes, jamais de
  // chevauchement vertical), donc réserver un écart proportionnel à
  // l'ascendance de son époux/épouse — potentiellement toute la largeur de
  // plusieurs générations de grands-parents — n'évite aucun chevauchement
  // réel, seulement de l'espace mort (voir l'en-tête du fichier). Les tests
  // historiques (Marguerite Gay, Pierre Guillon…) qui ont façonné le calcul
  // ci-dessous portent tous sur un conjoint SANS parent connu mais AVEC ses
  // boîtes d'ajout ouvertes (`addParentsFor`) — donc bien couvert par ce
  // garde-fou (`hasAscendantRow` vrai pour lui aussi) — pas sur le cas neuf,
  // désormais systématique en v3, d'un conjoint sans ce bouton du tout.
  const hasAscendantRow = (adultId: string): boolean =>
    family.parents.some((r) => r.adult.id === adultId) || (addParentsFor?.has(adultId) ?? false);
  if (!hasAscendantRow(family.adults[0].id) || !hasAscendantRow(family.adults[1].id)) {
    return COUPLE_GAP;
  }
  const widthFor = (adultId: string): number => {
    const ref = family.parents.find((r) => r.adult.id === adultId);
    // `ancestorHalfWidth` (pas `coupleWidth` nu) : une famille ascendante dont
    // les DEUX adultes n'ont eux-mêmes aucun parent connu peut avoir ses
    // propres boîtes « Ajouter le père »/« Ajouter la mère » ouvertes, qui
    // débordent du couple (voir `ancestorHalfWidth`) — sans en tenir compte
    // ici, l'écart réservé au conjoint voisin (ex. Marguerite Gay) sous-
    // estime la largeur réelle de cette ascendance et ses propres boîtes
    // d'ajout empiètent sur elle (bug utilisateur constaté sur un arbre réel).
    //
    // `ancestorHalfWidth` seule ne mesure que le couple de `ref.family`
    // (+ son propre débord de boîtes d'ajout), jamais SES PROPRES ascendants
    // (les grands-parents du pivot) — si ceux-ci sont eux-mêmes écartés l'un
    // de l'autre (ex. par `previousAncestor`, ou parce qu'ils ont chacun
    // leur propre fratrie), la vraie largeur de `ref.family` peut dépasser
    // largement cette estimation. Sans `measured.width` (une mise en page
    // réelle, position-indépendante) pour corriger le tir, le conjoint (ex.
    // Pierre Guillon, sans parent connu) n'est pas repoussé assez loin, et
    // ses boîtes d'ajout chevauchent les grands-parents du pivot (bug
    // utilisateur : Pierre Guillon / Catherine Lemoyne).
    if (ref) {
      // Mesure la largeur réelle de `ref.family` (fratrie et ascendants
      // compris) autour de la position propre du PIVOT (`adultId`, ex.
      // Rose) en son sein — PAS son centre géométrique symétrique : le pivot
      // n'est pas forcément au milieu de sa propre famille (ex. si son
      // conjoint — Jean Grégoire — a lui-même une ascendance large, il est
      // décalé loin du centre). Utiliser le centre géométrique sous-estime
      // alors l'espace réellement occupé du côté du conjoint DE CE PIVOT
      // (ex. Jean Grégoire), et le conjoint EXTÉRIEUR (ex. Pierre Guillon,
      // sans parent connu) n'est pas repoussé assez loin — ses boîtes
      // d'ajout chevauchent alors les grands-parents du pivot (bug
      // utilisateur : Pierre Guillon / Catherine Lemoyne).
      const measured = layoutFamily(ref.family, 0, 0, undefined, undefined, addParentsFor);
      const pivotNode = measured.nodes.find((n) => n.id === adultId);
      const pivotCenter = pivotNode ? pivotNode.x + NODE_WIDTH / 2 : 0;
      const measuredHalf = Math.max(
        pivotCenter - measured.minX,
        measured.minX + measured.width - pivotCenter,
      );
      return 2 * Math.max(measuredHalf, ancestorHalfWidth(ref.family, addParentsFor));
    }
    if (addParentsFor?.has(adultId)) return ADD_PARENTS_ROW_WIDTH;
    return NODE_WIDTH;
  };
  const wA = widthFor(family.adults[0].id);
  const wB = widthFor(family.adults[1].id);
  const minCenterDistance = (wA + wB) / 2 + ANCESTOR_MARGIN;
  return Math.max(COUPLE_GAP, minCenterDistance - NODE_WIDTH);
}

/**
 * Demi-largeur à réserver pour une famille ascendante candidate (`ref.family`
 * dans `layoutFamily`), calculée AVANT son placement réel — utilisée pour
 * l'écarter d'une famille ascendante voisine (voir `previousAncestor` dans
 * `layoutFamily`). Contrairement à `family.parents`/`selfWidth` (qui ne
 * mesurent que l'écart interne entre les deux adultes), ceci inclut le
 * débord VERS L'EXTÉRIEUR des boîtes d'ajout d'un adulte sans aucun parent
 * connu (`addParentsFor`) : ces boîtes (`ADD_PARENTS_ROW_WIDTH`, plus larges
 * qu'un adulte seul) dépassent le bord du couple du côté où elles ne sont
 * pas contenues par l'écartement interne — sans cette prise en compte,
 * l'adulte extérieur d'une ascendance (ex. Gérard) peut chevaucher
 * l'ascendance voisine (ex. Patrick) malgré un écartement interne correct
 * entre Gérard et son propre conjoint (Laurence).
 */
function ancestorHalfWidth(family: GenealogyFamily, addParentsFor?: ReadonlySet<string>): number {
  const { minX, maxX } = familyAddParentsExtent(family, addParentsFor);
  return Math.max(maxX, -minX);
}

/**
 * Étendue horizontale (bornes gauche/droite, en repère local centré sur le
 * couple à `0`) d'une famille en tenant compte du débord des boîtes d'ajout
 * de parent d'un adulte sans aucun parent connu (`addParentsFor`) — même
 * calcul que `ancestorHalfWidth`, mais SANS l'écraser en une demi-largeur
 * symétrique : nécessaire à `measureChild` (enfant fondant sa propre
 * famille) pour ancrer le sous-arbre sur la position réelle du FONDATEUR
 * (l'enfant, lien de sang avec la fratrie ci-dessus) plutôt que sur le
 * centre géométrique de son couple — centre qui diverge de la position du
 * fondateur dès que son conjoint a des boîtes d'ajout ouvertes (couple
 * élargi asymétriquement par `familyCoupleGap`), sans quoi le fondateur (et
 * son ascendance réelle, affichée au-dessus par la famille englobante) se
 * retrouve décalé par rapport à sa propre fratrie, et les boîtes d'ajout du
 * conjoint peuvent chevaucher cette ascendance (bug utilisateur constaté :
 * Etienne Denis, sans parent connu, dont les boîtes d'ajout chevauchaient la
 * génération d'Eustache Becu — le père de sa femme Anne).
 */
function familyAddParentsExtent(
  family: GenealogyFamily,
  addParentsFor?: ReadonlySet<string>,
): { minX: number; maxX: number } {
  const gap = familyCoupleGap(family, addParentsFor);
  const cw = coupleWidth(family.adults.length, gap);
  let minX = -cw / 2;
  let maxX = cw / 2;
  family.adults.forEach((adult, index) => {
    const hasRealAncestor = family.parents.some((r) => r.adult.id === adult.id);
    if (hasRealAncestor || !addParentsFor?.has(adult.id)) return;
    const centerOffset = -cw / 2 + index * (NODE_WIDTH + gap) + NODE_WIDTH / 2;
    minX = Math.min(minX, centerOffset - ADD_PARENTS_ROW_WIDTH / 2);
    maxX = Math.max(maxX, centerOffset + ADD_PARENTS_ROW_WIDTH / 2);
  });
  return { minX, maxX };
}

/**
 * Fraction de la hauteur d'une carte à laquelle se trouve le lien d'union
 * (voir `GenealogyTree.tsx`, handles gauche/droite positionnés à `73%` —
 * doit rester synchronisé avec cette valeur CSS).
 */
export const UNION_LINE_HEIGHT_FRACTION = 0.73;

/**
 * Ordonnée de départ du tronc vers les enfants.
 *
 * Remonter jusqu'au niveau du lien d'union (`canTouchUnionLine`) n'est sûr
 * que lorsque cette abscisse tombe dans l'ESPACE ENTRE les deux cartes d'un
 * couple (jamais sur une carte elle-même) : la carte étant opaque, un tronc
 * remontant au milieu d'une carte isolée (parent seul, ou enfant scindé sur
 * un seul parent réel — voir les appelants) la traverserait visuellement.
 * Dans tous les autres cas, on garde le comportement historique (bas de la
 * rangée), qui reste toujours dans l'espace vide entre les deux rangées.
 */
function unionAnchorBottomY(rowTopY: number, canTouchUnionLine: boolean): number {
  return rowTopY + NODE_HEIGHT * (canTouchUnionLine ? UNION_LINE_HEIGHT_FRACTION : 1);
}

/**
 * Réordonne les enfants d'une famille pour la mise en page (sans toucher à
 * `family.children`, dont l'ordre d'origine — l'ordre de naissance — reste
 * la source de vérité ailleurs) : l'éventuel enfant "elsewhere" (le pivot
 * dont cette famille est l'ascendant) est déplacé vers le MILIEU de la
 * fratrie plutôt que laissé à sa position de naissance.
 *
 * Cet ordre détermine directement l'ampleur du décalage nécessaire pour
 * aligner l'ascendant sur le pivot (voir `childCenterOffset`) : plus le
 * pivot est proche du bord de sa fratrie, plus ce décalage est grand (il
 * doit compenser presque toute la largeur de la fratrie d'un seul côté).
 * Le centrer réduit ce décalage à environ la moitié en moyenne — sans rien
 * changer à la garantie d'absence de chevauchement (la largeur totale
 * réservée et la position de chaque enfant les uns par rapport aux autres
 * restent identiques, seul l'ORDRE change).
 */
function withElsewhereCentered(
  children: GenealogyFamily["children"],
  reservedExtents?: ReadonlyMap<string, ReservedExtent>,
): GenealogyFamily["children"] {
  const elsewhereIndex = children.findIndex((child) => child.kind === "elsewhere");
  if (elsewhereIndex === -1) return children;
  const elsewhereChild = children[elsewhereIndex]!;
  const rest = children.filter((_, index) => index !== elsewhereIndex);
  const extent = reservedExtents?.get(elsewhereChild.person.id);
  if (extent && extent.before !== extent.after) {
    return extent.before <= extent.after
      ? [...rest, elsewhereChild]
      : [elsewhereChild, ...rest];
  }
  const middle = Math.floor(rest.length / 2);
  return [...rest.slice(0, middle), elsewhereChild, ...rest.slice(middle)];
}

/**
 * Regroupe les enfants d'une famille pour que ceux qui ne sont réellement
 * l'enfant que d'un seul des deux adultes affichés (issus d'une autre union
 * de ce parent, voir `child.parentIds` — ex. Iliana et Julie, enfants de
 * Claire avec d'autres conjoints que celui affiché ici) soient rapprochés du
 * côté de CE parent plutôt que dispersés par ordre de naissance dans toute
 * la fratrie. Sans ce regroupement, `matchedParentXs` (plus bas) ancre déjà
 * correctement le TRAIT sur le bon parent, mais le BLOC de l'enfant peut
 * atterrir loin de lui, relié seulement par un tronc en biais. Les enfants
 * communs aux deux adultes (ou "elsewhere") restent groupés au centre, dans
 * leur ordre relatif d'origine (l'ordre de naissance au sein de chaque
 * groupe est préservé).
 */
/**
 * Groupe (0 = premier adulte seul, 1 = les deux / aucun parent connu /
 * "elsewhere", 2 = second adulte seul) auquel appartient un enfant, d'après
 * son parent réel (`child.parentIds`, voir `GenealogyChild`). Une seule
 * définition, réutilisée à la fois pour l'ORDRE (`withChildrenGroupedByParent`)
 * et pour la LARGEUR/L'ANCRAGE (`placeChildrenOffsets`) — sans quoi les deux
 * pourraient diverger et produire un ordre incohérent avec les positions
 * réellement calculées.
 */
function childGroupIndex(
  child: GenealogyFamily["children"][number],
  adults: GenealogyPerson[],
): 0 | 1 | 2 {
  if (adults.length !== 2) return 1;
  const parentIds = child.kind === "elsewhere" ? undefined : child.parentIds;
  if (parentIds?.length === 1 && parentIds[0] === adults[0].id) return 0;
  if (parentIds?.length === 1 && parentIds[0] === adults[1].id) return 2;
  return 1;
}

function withChildrenGroupedByParent(
  children: GenealogyFamily["children"],
  adults: GenealogyPerson[],
): GenealogyFamily["children"] {
  if (adults.length !== 2) return children;
  const groups: GenealogyChild[][] = [[], [], []];
  for (const child of children) groups[childGroupIndex(child, adults)].push(child);
  return [...groups[0], ...groups[1], ...groups[2]];
}

/**
 * Résout, pour 1 à 3 groupes (étendue avant/après leur référence + ancre
 * idéale chacun, dans l'ordre gauche→droite), leur centre final : aussi
 * proche que possible de leur ancre, sans jamais chevaucher le groupe voisin
 * (écart minimal entre bords). `befores`/`afters` (plutôt qu'une largeur
 * symétrique) : un groupe peut être asymétrique autour de sa propre
 * référence (voir `placeChildrenOffsets`, qui rapproche les enfants sans
 * sous-arbre affiché de cette référence et laisse déborder ceux qui en ont
 * un plutôt que d'étaler tout le groupe symétriquement). Quand deux groupes
 * voisins sont trop proches, le décalage nécessaire est réparti entre eux au
 * PRORATA de leur largeur totale — le plus large (donc le plus visible, ex.
 * Iliana et Julie groupées ensemble, voir `childGroupIndex`) cède
 * PROPORTIONNELLEMENT MOINS de terrain que le plus étroit (souvent un unique
 * enfant commun au couple) : un partage strictement égal pénaliserait autant
 * le petit groupe que le grand, alors qu'un même décalage en pixels s'éloigne
 * relativement plus de son ancre pour le petit groupe (une seule personne,
 * très visible en tant que telle) que pour le grand (dont le centre importe
 * moins que la cohésion du groupe entier avec son parent réel). Quelques
 * passes de relaxation suffisent : au plus 3 groupes existent jamais ici
 * (voir `childGroupIndex`), donc au plus 2 paires voisines à satisfaire, une
 * éventuelle correction en cascade convergeant en 2-3 passes.
 */
function resolveGroupCenters(
  befores: number[],
  afters: number[],
  anchors: number[],
  gap: number,
): number[] {
  const n = befores.length;
  if (n <= 1) return [...anchors];
  const minGap = (i: number): number => afters[i] + befores[i + 1] + gap;

  const centers = [...anchors];
  for (let pass = 0; pass < 8; pass += 1) {
    let violated = false;
    for (let i = 0; i < n - 1; i += 1) {
      const required = minGap(i);
      const deficit = required - (centers[i + 1] - centers[i]);
      if (deficit <= 0) continue;
      violated = true;
      const widthI = befores[i] + afters[i];
      const widthNext = befores[i + 1] + afters[i + 1];
      const widthSum = widthI + widthNext;
      centers[i] -= (deficit * widthNext) / widthSum;
      centers[i + 1] += (deficit * widthI) / widthSum;
    }
    if (!violated) break;
  }
  return centers;
}

/**
 * Calcule la position finale (décalage par rapport à `centerX`, pas encore
 * une abscisse absolue) de chaque enfant d'une famille déjà groupé et
 * ordonné (voir `withChildrenGroupedByParent`) : les enfants propres au
 * couple (ou "elsewhere") restent centrés sur le couple entier (ancre 0,
 * comportement historique) ; ceux qui ne sont l'enfant que d'un seul adulte
 * (issus d'une autre union de ce parent) sont ancrés sur le bloc de CE
 * parent plutôt que sur le milieu du couple (demande utilisateur : Iliana
 * et Julie doivent être centrées sur Claire, pas dispersées dans toute la
 * fratrie). Quand la place manque pour honorer les deux ancres à la fois
 * (le couple est trop resserré pour la largeur réelle de ces groupes),
 * `resolveGroupCenters` répartit l'écart nécessaire entre les groupes en
 * conflit plutôt que de tout reporter sur un seul.
 */
function placeChildrenOffsets(
  children: GenealogyFamily["children"],
  childLayouts: { width: number; before: number; after: number }[],
  adults: GenealogyPerson[],
  coupleGap: number,
): { offsets: number[]; minOffset: number; maxOffset: number } {
  const n = children.length;
  const bucketOf = children.map((child) => childGroupIndex(child, adults));
  const localOffset = new Array<number>(n).fill(0);

  const cw = coupleWidth(adults.length, coupleGap);
  const adultOffset = (index: number): number =>
    index * (NODE_WIDTH + coupleGap) - cw / 2 + NODE_WIDTH / 2;

  // Un enfant compte comme « large » quand son propre sous-arbre déborde
  // potentiellement du centre de SON PROPRE bloc — soit parce qu'il a fondé
  // une famille (conjoint affiché à ses côtés, avec ou sans descendance
  // affichée), soit parce qu'il est "elsewhere" (débord du conjoint du pivot
  // ascendant). Sert à empêcher qu'un tel débord n'entraîne tout le reste de
  // la fratrie loin du centre du couple (voir la boucle ci-dessous, bug
  // utilisateur : Jules, Albert et Emile — sans descendance affichée — se
  // retrouvaient éloignés du centre uniquement parce que leur frère
  // Alexandre, lui, en affiche une).
  //
  // v3 : un couple SANS descendance affichée compte désormais large lui
  // aussi (avant, seul `family.children.length > 0` comptait) — demande
  // utilisateur : le conjoint d'un frère/sœur (ex. Christine, épouse de
  // Sylvestre, avant même la naissance de leurs enfants) ne doit jamais
  // peser dans le centrage de l'ascendant, seulement se placer entre le
  // premier et le dernier enfant réel. Ce plafonnement ne corrige que le
  // calcul de RÉFÉRENCE (centrage) ci-dessous — il ne modifie ni la mise en
  // paquet réelle (`rawPos`, qui doit rester bord-à-bord SANS chevauchement
  // avec Christine) ni `familyCoupleGap`, qui doit continuer à mesurer la
  // largeur RÉELLE (Christine comprise) pour ne jamais chevaucher une
  // ascendance voisine (ex. Robert/Josiane) — un couple avec conjoint reste
  // donc, à juste titre, structurellement plus large qu'une simple feuille,
  // ce qui peut légitimement élargir l'écart entre deux ascendances côte à
  // côte ; seul le CENTRAGE de l'ascendant sur SA PROPRE fratrie ignore ce
  // débord.
  //
  // "elsewhere" compte TOUJOURS comme large : sa réservation (`before`/
  // `after`, voir `ReservedExtent`) n'est par construction pas forcément
  // symétrique (elle capture le débord du CONJOINT du pivot, potentiellement
  // élargi par ses propres boîtes d'ajout de parent) — l'inclure comme
  // référence de centrage entraînerait la fratrie (ici, la vraie fratrie de
  // l'ascendant) loin du centre du couple ascendant à cause de ce débord,
  // sans qu'aucune vraie personne n'en ait besoin (bug utilisateur : les
  // boîtes d'ajout de Catherine Lemoyne, épouse de Jean Grégoire Leconte,
  // chevauchaient Joachim Leconte — le père de Jean Grégoire — dès que Jean
  // Grégoire avait lui-même une sœur, ce qui retournait l'orientation du
  // couple Jean Grégoire/Catherine et exposait ce débord côté ascendant).
  const isWideChild = (idx: number): boolean => {
    const child = children[idx];
    return child.kind === "elsewhere" || child.kind === "family";
  };

  const presentBuckets: number[] = [];
  const groupBefores: number[] = [];
  const groupAfters: number[] = [];
  const groupAnchors: number[] = [];

  for (let bucket = 0; bucket < 3; bucket += 1) {
    const idxs: number[] = [];
    for (let i = 0; i < n; i += 1) if (bucketOf[i] === bucket) idxs.push(i);
    if (idxs.length === 0) continue;
    let groupBefore: number;
    let groupAfter: number;
    if (idxs.length === 1) {
      // Seul dans son groupe : son ancre (`before`/`after` peuvent être
      // asymétriques pour une famille emboîtée dont l'ascendance du conjoint
      // déborde plus d'un côté que de l'autre, voir `measureChild`) tombe
      // directement sur le centre du groupe — rien à empaqueter à côté de
      // lui. Sans ce cas particulier, la formule ci-dessous (pensée pour
      // empaqueter plusieurs frères/sœurs bord à bord) centrerait à tort
      // l'ENVELOPPE (potentiellement très asymétrique) plutôt que l'ancre
      // elle-même, décalant l'enfant unique loin de son emplacement naturel
      // (bug utilisateur : Anne Becu, seule enfant d'Eustache/Marie, décalée
      // par le débord des boîtes d'ajout de son mari Etienne Denis).
      localOffset[idxs[0]] = 0;
      groupBefore = childLayouts[idxs[0]].before;
      groupAfter = childLayouts[idxs[0]].after;
    } else {
      // Empaquette d'abord la fratrie bord à bord, dans un repère brut
      // arbitraire (pas encore centré) : `rawPos` est l'ancre de chaque
      // enfant dans ce repère, sans chevauchement entre voisins.
      const rawPos = new Map<number, number>();
      let cursor = 0;
      for (const idx of idxs) {
        rawPos.set(idx, cursor + childLayouts[idx].before);
        cursor += childLayouts[idx].width + SIBLING_GAP;
      }
      // Référence de centrage du groupe : l'enveloppe de TOUS les enfants,
      // mais en plafonnant la contribution d'un enfant "large"
      // (`isWideChild` — descendance affichée, ou "elsewhere" avec une
      // réservation asymétrique due au conjoint du pivot) à la demi-largeur
      // de son seul bloc visuel (`NODE_WIDTH / 2`) plutôt que sa pleine
      // réservation. Un enfant large reste ainsi excédentaire par rapport à
      // cette référence pour sa PART EN TROP (son sous-arbre, ou l'espace
      // réservé pour un conjoint qui ne se dessine jamais ici) et déborde
      // vers l'extérieur au lieu d'entraîner tout le groupe avec lui — mais
      // sa propre carte, elle, compte bien dans le centrage (v3 : demande
      // utilisateur, « centrer les parents sur leurs enfants sauf cas
      // bloquant » — les exclure entièrement, comme le faisait le moteur
      // existant, décale l'ascendant du vrai centre visuel dès que l'enfant
      // large n'est pas déjà au centre du groupe, ex. Jacky/Sylvestre/
      // Josette : Josette, dernière du groupe et mariée à quelqu'un dont
      // l'ascendance est affichée, décalait Georges/Jacqueline de 74px par
      // rapport au centre réel des trois cartes — bug utilisateur constaté
      // sur `arbre-importe-2`). Une feuille ordinaire (même avec des boîtes
      // d'ajout ouvertes, plus large que `NODE_WIDTH`) n'est PAS plafonnée :
      // seule la part `isWideChild` (subtree/asymétrie du conjoint) l'est,
      // pour ne rien changer aux cas déjà couverts par les tests existants.
      let refMin = Infinity;
      let refMax = -Infinity;
      for (const idx of idxs) {
        const cap = isWideChild(idx) ? NODE_WIDTH / 2 : Infinity;
        refMin = Math.min(refMin, rawPos.get(idx)! - Math.min(childLayouts[idx].before, cap));
        refMax = Math.max(refMax, rawPos.get(idx)! + Math.min(childLayouts[idx].after, cap));
      }
      const reference = (refMin + refMax) / 2;
      for (const idx of idxs) {
        localOffset[idx] = rawPos.get(idx)! - reference;
      }
      // Étendue réelle du groupe autour de cette référence (potentiellement
      // asymétrique désormais) — nécessaire à `resolveGroupCenters` pour
      // continuer à garantir l'absence de chevauchement avec un groupe
      // voisin (bucket 0/2, rare : enfants issus d'une autre union du
      // fondateur).
      let groupMin = Infinity;
      let groupMax = -Infinity;
      for (const idx of idxs) {
        groupMin = Math.min(groupMin, localOffset[idx] - childLayouts[idx].before);
        groupMax = Math.max(groupMax, localOffset[idx] + childLayouts[idx].after);
      }
      groupBefore = -groupMin;
      groupAfter = groupMax;
    }
    presentBuckets.push(bucket);
    groupBefores.push(groupBefore);
    groupAfters.push(groupAfter);
    groupAnchors.push(bucket === 1 ? 0 : adultOffset(bucket === 0 ? 0 : 1));
  }

  const resolvedCenters = resolveGroupCenters(groupBefores, groupAfters, groupAnchors, SIBLING_GAP);
  const bucketCenter = new Map<number, number>();
  presentBuckets.forEach((bucket, gi) => bucketCenter.set(bucket, resolvedCenters[gi]));

  const offsets = new Array<number>(n);
  let minOffset = 0;
  let maxOffset = 0;
  for (let i = 0; i < n; i += 1) {
    const center = bucketCenter.get(bucketOf[i]) ?? 0;
    const finalOffset = center + localOffset[i];
    offsets[i] = finalOffset;
    if (i === 0) {
      minOffset = finalOffset - childLayouts[i].before;
      maxOffset = finalOffset + childLayouts[i].after;
    } else {
      minOffset = Math.min(minOffset, finalOffset - childLayouts[i].before);
      maxOffset = Math.max(maxOffset, finalOffset + childLayouts[i].after);
    }
  }
  return { offsets, minOffset, maxOffset };
}

/**
 * Réservation d'espace pour un enfant "elsewhere" (voir `measureChild`) :
 * PAS forcément symétrique. `before`/`after` sont l'espace nécessaire de
 * chaque côté de l'ANCRE du pivot dans sa propre famille (son `centerX` si
 * un seul parent y est affiché, son `adultX` — son bloc précisément — si
 * les deux le sont, voir la boucle des ancêtres) : si le pivot est un des
 * deux adultes d'un couple, son couple + ses enfants (largeur `selfWidth`)
 * ne sont PAS centrés sur son propre bloc, mais sur le `centerX` de SA
 * famille — `before`/`after` capturent cette asymétrie. Une réservation
 * symétrique (comme avant ce correctif) sous-estimerait l'espace à
 * réserver du côté où le conjoint et les enfants du pivot débordent, et
 * chevaucherait le frère/sœur suivant placé juste après dans la fratrie de
 * l'ascendant (constaté : la fratrie du pivot ne chevauchait plus rien,
 * mais le conjoint du pivot pouvait chevaucher SES PROPRES frères/sœurs à
 * lui, positionnés dans la génération de l'ascendant).
 */
type ReservedExtent = { before: number; after: number };

/**
 * Indique que, dans la fratrie où cette famille apparaît comme enfant
 * (`personId` en est le fondateur), il n'y a des frères/sœurs QUE d'un seul
 * côté (`side`) — jamais des deux, jamais d'aucun (voir `sideFacingIndex`).
 * Sert à orienter le couple de cette famille (voir `orderAdults`) pour que
 * le fondateur (lien de sang avec la fratrie) fasse face à ce côté, et son
 * conjoint (sans lien avec cette fratrie) se retrouve à l'opposé plutôt que
 * coincé entre deux membres de la fratrie.
 */
type SiblingSideHint = { personId: string; side: "left" | "right" };

/**
 * Détermine, à partir de la présence de contenu de chaque côté d'un enfant
 * dans une fratrie, le côté vers lequel orienter le fondateur — uniquement
 * quand un seul côté a du contenu (sinon aucune orientation ne peut éviter
 * complètement le voisinage d'un membre de la fratrie, voir la file
 * `roadmap.md`) : `undefined` si les deux côtés ont du contenu (fratrie de
 * part et d'autre, cas non résolu par un couple à seulement deux membres)
 * ou si aucun n'en a (enfant unique, rien à éviter).
 */
function sideFacingIndex(hasLeft: boolean, hasRight: boolean): 0 | 1 | undefined {
  if (hasLeft === hasRight) return undefined;
  return hasRight ? 1 : 0;
}

/**
 * Indice de fratrie d'un enfant "family" au sein d'une liste d'enfants déjà
 * réordonnée (voir `withElsewhereCentered`) : renvoie un `SiblingSideHint`
 * si un seul côté (gauche ou droite) contient un autre enfant, pour que
 * l'appelant (`measureChild`, `childCenterOffset`) le transmette à
 * `layoutFamily` lors de la mise en page réelle de cette famille imbriquée.
 */
function siblingHintForChildAt(
  children: GenealogyFamily["children"],
  index: number,
): SiblingSideHint | undefined {
  const child = children[index];
  if (child.kind !== "family") return undefined;
  const sideIndex = sideFacingIndex(index > 0, index < children.length - 1);
  if (sideIndex === undefined) return undefined;
  return { personId: child.person.id, side: sideIndex === 1 ? "right" : "left" };
}

/**
 * Ordonne les deux adultes d'un couple pour que celui qui a un lien de sang
 * avec une fratrie voisine (soit via `family.parents` — le pivot d'une
 * ascendance affichée dont la fratrie de naissance n'a du contenu que d'un
 * côté, soit via `hint` — un fondateur imbriqué dans la fratrie d'une autre
 * famille, transmis par l'appelant) lui fasse face, plutôt que son conjoint
 * (sans rapport avec cette fratrie), qui se retrouverait sinon coincé entre
 * deux membres de la fratrie (demande utilisateur, capture d'écran : « les
 * conjoints ne doivent pas se retrouver entre des personnes de la même
 * fratrie »). Sans ascendance affichée à fratrie unilatérale ni `hint`,
 * l'ordre d'origine (`family.adults`, stable) est conservé.
 */
function orderAdults(family: GenealogyFamily, hint?: SiblingSideHint): GenealogyPerson[] {
  let adults = family.adults;
  if (adults.length !== 2) return adults;
  for (const ref of family.parents) {
    const siblings = withElsewhereCentered(ref.family.children);
    const index = siblings.findIndex(
      (child) => child.kind === "elsewhere" && child.person.id === ref.adult.id,
    );
    if (index === -1) continue;
    const sideIndex = sideFacingIndex(index > 0, index < siblings.length - 1);
    if (sideIndex === undefined) continue;
    const currentIndex = adults.findIndex((adult) => adult.id === ref.adult.id);
    if (currentIndex !== -1 && currentIndex !== sideIndex) adults = [adults[1], adults[0]];
    break;
  }
  if (hint) {
    const currentIndex = adults.findIndex((adult) => adult.id === hint.personId);
    const wantIndex = hint.side === "right" ? 1 : 0;
    if (currentIndex !== -1 && currentIndex !== wantIndex) adults = [adults[1], adults[0]];
  }
  return adults;
}

/**
 * Mesure la largeur/mise en page d'un enfant du bloc « enfants » d'une
 * famille, sans le positionner (coordonnées locales à 0). "elsewhere" est un
 * enfant déjà rendu ailleurs (pivot dont cette famille est l'ascendant) :
 * sa largeur réservée vient de `reservedExtents` (calculée par l'appelant à
 * partir de sa propre mise en page), pas recalculée ici — sans quoi la
 * fratrie se recentrerait sur un espace ne réservant aucune place pour lui,
 * et chevaucherait son bloc, rendu séparément à un autre endroit.
 *
 * `before`/`after` : espace de chaque côté de l'ancre logique de cet enfant
 * (son propre centre pour "leaf"/"family", symétriques ; l'ancre du pivot
 * pour "elsewhere", potentiellement asymétrique — voir `ReservedExtent`).
 */
function measureChild(
  child: GenealogyFamily["children"][number],
  reservedExtents: ReadonlyMap<string, ReservedExtent>,
  siblingHint?: SiblingSideHint,
  addParentsFor?: ReadonlySet<string>,
): {
  width: number;
  before: number;
  after: number;
  layout: FamLayout | null;
  /** Position (repère local à `layout`, avant décalage) du centre du bloc du
   * FONDATEUR (`child.person`) au sein de son propre sous-arbre — seulement
   * pour "family" (`layout.minX` ne suffit pas dès que le sous-arbre n'est
   * plus symétrique autour de lui, voir l'ancrage dans la boucle appelante). */
  founderCenter?: number;
} {
  if (child.kind === "leaf") {
    // Une feuille sans conjoint ni ascendant connu, dont les boîtes d'ajout
    // de parent sont ouvertes, réserve `ADD_PARENTS_ROW_WIDTH` (boîtes plus
    // larges qu'un simple bloc personne) plutôt que `NODE_WIDTH` — sinon
    // deux frères/sœurs adjacents ouvrant chacun les leurs (écartés
    // seulement de `SIBLING_GAP`, bien plus étroit) se chevauchent (bug
    // utilisateur constaté). Le bloc personne reste rendu à `x: 0` (taille
    // visuelle inchangée) : seul l'espace RÉSERVÉ autour de lui grandit.
    const width = addParentsFor?.has(child.person.id) ? ADD_PARENTS_ROW_WIDTH : NODE_WIDTH;
    return {
      width,
      before: width / 2,
      after: width / 2,
      layout: {
        nodes: [{ id: child.person.id, x: 0, y: 0, person: child.person }],
        edges: [],
        width,
        height: NODE_HEIGHT,
        minX: -width / 2,
      },
    };
  }
  if (child.kind === "elsewhere") {
    const extent = reservedExtents.get(child.person.id) ?? {
      before: NODE_WIDTH / 2,
      after: NODE_WIDTH / 2,
    };
    return { width: extent.before + extent.after, before: extent.before, after: extent.after, layout: null };
  }
  const layout = layoutFamily(child.family, 0, 0, new Map(), siblingHint, addParentsFor);
  // `layout.width`/`layout.minX` sont la boîte englobante des NŒUDS réels de
  // cette famille emboîtée (personnes), qui ne « voit » jamais les boîtes
  // d'ajout de parent (simple habillage CSS côté client, pas des nœuds de
  // mise en page) — sans `familyAddParentsExtent`, un fondateur sans aucun
  // parent connu ouvrant ces boîtes réserverait trop peu d'espace face à sa
  // fratrie adjacente (même largeur `ADD_PARENTS_ROW_WIDTH`, même débord
  // extérieur que dans la boucle des ascendants, voir `ancestorHalfWidth`).
  const addExtent = familyAddParentsExtent(child.family, addParentsFor);
  const minX = Math.min(layout.minX, addExtent.minX);
  const maxX = Math.max(layout.minX + layout.width, addExtent.maxX);
  // Ancre sur la position réelle du FONDATEUR (`child.person`, un des
  // adultes de `child.family`) plutôt que sur le centre géométrique du
  // couple qu'il forme avec son conjoint : ce centre diverge de la position
  // du fondateur dès que le couple est élargi de façon asymétrique (conjoint
  // avec une vraie ascendance plus large, ou ses propres boîtes d'ajout
  // ouvertes, voir `familyCoupleGap`) — sans cet ancrage, le fondateur (et
  // son ascendance réelle, affichée au-dessus par la famille englobante) se
  // décale par rapport à sa propre fratrie, et les boîtes d'ajout de son
  // conjoint peuvent chevaucher cette ascendance (bug utilisateur : Etienne
  // Denis, sans parent connu, dont les boîtes d'ajout chevauchaient la
  // génération d'Eustache Becu, père de sa femme Anne).
  const founderX = layout.nodes.find((node) => node.id === child.person.id)?.x ?? 0;
  const founderCenter = founderX + NODE_WIDTH / 2;
  const before = founderCenter - minX;
  const after = maxX - founderCenter;
  return { width: maxX - minX, before, after, layout, founderCenter };
}

/**
 * Décalage (indépendant de `centerX`) du centre d'un enfant donné par
 * rapport au `centerX` de sa famille, à partir des largeurs mesurées.
 *
 * Sert à choisir, AVANT de placer un ascendant, le `centerX` qui alignera
 * exactement son enfant "elsewhere" (le pivot, déjà positionné plus bas)
 * sur la position réelle de ce pivot — plutôt que de centrer l'ascendant
 * sur son propre couple, ce qui décale toute sa fratrie par rapport au
 * pivot (déjà placé indépendamment), les faisant chevaucher.
 */
function childCenterOffset(
  family: GenealogyFamily,
  childId: string,
  reservedExtents: ReadonlyMap<string, ReservedExtent>,
  addParentsFor?: ReadonlySet<string>,
): number {
  const adults = orderAdults(family);
  const children = withChildrenGroupedByParent(
    withElsewhereCentered(family.children, reservedExtents),
    adults,
  );
  const childLayouts = children.map((child, index) =>
    measureChild(child, reservedExtents, siblingHintForChildAt(children, index), addParentsFor),
  );
  // Le vrai `coupleGap` de `family` (potentiellement élargi par ses propres
  // ascendants ou boîtes d'ajout, voir `familyCoupleGap`) plutôt que la
  // constante `COUPLE_GAP` nue : cette fonction est appelée AVANT la mise en
  // page réelle de `family`, mais `familyCoupleGap` ne dépend que de
  // `family.parents`/`addParentsFor` (calculable indépendamment, sans
  // dépendance circulaire). Une approximation trop étroite ici désaligne le
  // décalage retourné par rapport à la position réellement calculée ensuite
  // par `layoutFamily`, laissant un résidu de chevauchement (bug utilisateur :
  // Pierre Guillon / Catherine Lemoyne, réduit mais pas éliminé tant que
  // cette fonction utilisait `COUPLE_GAP`).
  const index = children.findIndex((child) => child.person.id === childId);
  if (index === -1) return 0;
  const coupleGap = familyCoupleGap(family, addParentsFor);
  return placeChildrenOffsets(children, childLayouts, adults, coupleGap).offsets[index];
}

/**
 * Calcule la mise en page d'une famille, le couple étant centré sur l'abscisse
 * `centerX` et la rangée du couple étant à l'ordonnée `topY` (coin supérieur).
 *
 * L'écart entre les deux époux est élargi si besoin pour que les colonnes de
 * leurs familles de parents respectives ne se chevauchent jamais.
 *
 * `reservedExtents` (facultatif) : espace à réserver pour les enfants
 * "elsewhere" de CETTE famille (voir `measureChild`, `ReservedExtent`) —
 * fourni par l'appelant quand cette famille est mesurée comme ascendant
 * d'un pivot.
 *
 * `siblingHint` (facultatif) : côté vers lequel orienter le fondateur de
 * cette famille au sein du couple (voir `orderAdults`), quand cette famille
 * est elle-même rendue comme enfant imbriqué dans la fratrie d'une autre
 * famille (fourni par l'appelant, `measureChild`) — sans rapport avec le
 * mécanisme symétrique basé sur `family.parents`, géré indépendamment par
 * `orderAdults`.
 */
function layoutFamily(
  family: GenealogyFamily,
  centerX: number,
  topY: number,
  reservedExtents: ReadonlyMap<string, ReservedExtent> = new Map(),
  siblingHint?: SiblingSideHint,
  addParentsFor?: ReadonlySet<string>,
): FamLayout {
  const nodes: GenealogyLayoutNode[] = [];
  const edges: GenealogyLayoutEdge[] = [];

  const adults = orderAdults(family, siblingHint);

  // Écart entre les deux époux, élargi si besoin pour que leurs boîtes
  // d'ascendants respectives ne se chevauchent pas. Utilise la largeur du
  // seul **couple ascendant** (pas toute sa fratrie, potentiellement bien
  // plus large et sans rapport avec ce risque de collision précis — sans
  // quoi un ascendant avec une fratrie nombreuse écarterait démesurément
  // les deux époux de la génération du dessous). Ne dépend que de
  // `family.parents` (accès direct, pas de récursion) : calculable avant
  // tout le reste, sans dépendance circulaire. Un adulte sans aucun parent
  // connu ni restant à charger, mais dont les boîtes d'ajout sont ouvertes
  // (`addParentsFor`), est traité comme une ascendance virtuelle de largeur
  // `ADD_PARENTS_ROW_WIDTH` — sinon les deux boîtes de deux conjoints
  // ouvrant chacun les leurs se chevauchent (bug utilisateur constaté).
  const coupleGap = familyCoupleGap(family, addParentsFor);

  const cw = coupleWidth(adults.length, coupleGap);
  const coupleX = centerX - cw / 2;

  // Largeur propre de cette famille (couple + ses enfants), avec le VRAI
  // coupleGap (déjà élargi ci-dessus si besoin, sans plus aucune
  // approximation) : c'est ce qu'il faut réserver côté ascendant si cette
  // famille y apparaît un jour comme enfant "elsewhere". L'éventuel enfant
  // "elsewhere" est traité au milieu de la fratrie (voir
  // `withElsewhereCentered`), pas à sa position de naissance : plus il est
  // proche du bord, plus le décalage nécessaire pour aligner l'ascendant
  // dessus (voir la boucle des ancêtres plus bas) est grand — un ascendant
  // dont le pivot est le premier ou dernier d'une fratrie nombreuse se
  // retrouve alors décalé de près de toute la largeur de cette fratrie,
  // très loin de sa position naturelle (constaté sur l'arbre réel : deux
  // ascendances toutes deux décalées dans le même sens, dont les traits
  // semblent alors se rejoindre).
  const children = withChildrenGroupedByParent(
    withElsewhereCentered(family.children, reservedExtents),
    adults,
  );
  const childLayouts = children.map((child, index) =>
    measureChild(child, reservedExtents, siblingHintForChildAt(children, index), addParentsFor),
  );
  // Position (décalage par rapport à `centerX`) de chaque enfant, calculée
  // une seule fois ici (avant les ascendants, dont dépend `selfWidth`
  // ci-dessous) et réutilisée telle quelle dans la boucle de placement plus
  // bas — voir `placeChildrenOffsets` (ancrage sur le parent réel pour les
  // enfants issus d'une autre union du fondateur).
  const childPlacement = placeChildrenOffsets(children, childLayouts, adults, coupleGap);
  // v3 : troisième différence volontaire avec le moteur existant — bug
  // utilisateur, arbre réel `arbre-importe-2` : quand Josette (mariée à
  // Patrick, dont l'ascendance est elle aussi affichée) est rendue
  // "elsewhere" dans SA PROPRE fratrie (Jacky, Sylvestre), la réservation
  // `reserved` ci-dessous (boucle des ancêtres, plus bas) utilisait le
  // moteur existant `selfWidth` (couple + ENFANTS de Josette, potentiellement
  // élargi par le conjoint d'un de ses propres enfants — ex. Anne-Karine,
  // conjointe de Jonathan). Deux générations n'entrent jamais en collision
  // verticale (rangées différentes) : cette largeur ne protège donc rien de
  // réel à la rangée de Jacky/Sylvestre, seulement de l'espace mort qui
  // écarte inutilement le frère/sœur adjacent à Josette. `coupleOnlyWidth`
  // ne retient donc que le couple lui-même (+ débord des boîtes d'ajout d'un
  // adulte sans parent connu, même logique que le moteur existant), sans
  // jamais tenir compte de `childPlacement`.
  let coupleOnlyHalfSpan = cw / 2;
  adults.forEach((adult, index) => {
    const hasRealAncestor = family.parents.some((ref) => ref.adult.id === adult.id);
    if (hasRealAncestor || !addParentsFor?.has(adult.id)) return;
    const centerOffset = coupleX + index * (NODE_WIDTH + coupleGap) + NODE_WIDTH / 2 - centerX;
    coupleOnlyHalfSpan = Math.max(coupleOnlyHalfSpan, Math.abs(centerOffset) + ADD_PARENTS_ROW_WIDTH / 2);
  });
  const coupleOnlyWidth = coupleOnlyHalfSpan * 2;

  adults.forEach((adult, index) => {
    nodes.push({
      id: adult.id,
      x: nextNodePosition(coupleX + index * (NODE_WIDTH + coupleGap)),
      y: nextNodePosition(topY),
      person: adult,
    });
  });

  if (adults.length === 2) {
    edges.push({
      id: `union:${adults[0].id}:${adults[1].id}`,
      source: adults[0].id,
      target: adults[1].id,
      kind: "union",
    });
  }

  // Ancêtres : chaque génération remonte d'un cran. Deux cas, selon que ce
  // couple a une ou deux ascendances rattachées :
  // - Une seule ascendance (ex. le père seul, ou déjà fusionné avec la mère
  //   plus haut) : rien ne "partage" la place réservée pour ce couple dans la
  //   fratrie de l'ascendant — on peut donc centrer l'ascendant sur `centerX`
  //   (le couple entier, symétrique), ce qui aligne exactement le bloc
  //   ascendant sur le bloc réellement rendu plus bas (même largeur
  //   `selfWidth`, même centre). C'est ce qui évite le chevauchement avec la
  //   fratrie du pivot côté ascendant (bug initial : plusieurs enfants ayant
  //   chacun un conjoint).
  // - Deux ascendances (père ET mère toutes deux affichées) : centrer TOUTES
  //   LES DEUX sur le même `centerX` les ferait converger au même endroit et
  //   se chevaucher, puisque `centerX` ne dépend pas de l'adulte concerné.
  //   On aligne alors chacune sur `adultX` (le bloc de CET adulte
  //   précisément), qui diffère naturellement entre le père et la mère et
  //   les répartit de part et d'autre du couple.
  // Dans les deux cas, `offset` corrige la position si le pivot a lui-même
  // une fratrie côté ascendant (d'autres enfants dans `ref.family`) : sans
  // lui, la position ne tiendrait pas compte de leur largeur réelle et
  // empièterait dessus.
  // Une boîte « Ajouter le père »/« Ajouter la mère » ouverte pour l'AUTRE
  // adulte du couple compte comme du contenu visuel de son côté, au même
  // titre qu'une vraie ascendance : sans en tenir compte ici, un couple à
  // une seule vraie ascendance (ex. Nicolas, dont les parents sont connus)
  // mais dont le conjoint (ex. Marguerite, sans parent connu) a ses boîtes
  // d'ajout ouvertes centrerait à tort l'ascendance sur `centerX` (le milieu
  // du COUPLE ENTIER) plutôt que sur le bloc de Nicolas lui-même — or
  // `centerX` est alors décalé vers le conjoint (couple élargi pour loger ses
  // boîtes, voir `familyCoupleGap`), ce qui pousse l'ascendance affichée à
  // chevaucher les boîtes d'ajout du conjoint (bug utilisateur constaté :
  // les boîtes de Marguerite Gay chevauchaient la génération de Nicolas
  // Louvet père/Jeanne Simon).
  const hasSingleAncestry =
    family.parents.length === 1 &&
    !adults.some(
      (adult) =>
        adult.id !== family.parents[0]!.adult.id && addParentsFor?.has(adult.id),
    );
  // Filet de sécurité pour le cas à deux ascendances : aligner chaque
  // ascendant sur sa propre fratrie (voir `reserved` ci-dessous, nécessaire
  // pour éviter que le conjoint du pivot ne chevauche la fratrie de
  // l'ascendant) peut, par pure coïncidence mathématique quand les DEUX
  // ascendances ont une fratrie de structure symétrique (même largeur de
  // part et d'autre), faire converger les deux ascendants vers EXACTEMENT
  // le même point — réintroduisant alors le chevauchement entre les deux
  // ascendances que l'ancrage sur `adultX` visait justement à empêcher.
  // Repousse donc l'ascendant courant si nécessaire pour garantir un
  // minimum d'écart avec le précédent déjà placé.
  let previousAncestor: { centerX: number; halfWidth: number; adultX: number } | undefined;
  for (const ref of family.parents) {
    const adultIndex = adults.findIndex((adult) => adult.id === ref.adult.id);
    if (adultIndex === -1) continue;
    const adultX = coupleX + adultIndex * (NODE_WIDTH + coupleGap) + NODE_WIDTH / 2;
    const ancestorTopY = topY - GENERATION_GAP;
    // v3 : `hasSingleAncestry` centre historiquement sur `centerX` (le
    // couple entier, conjoint compris) — correct quand ce couple n'a AUCUN
    // autre enfant dans la fratrie de l'ascendant (rien à réconcilier,
    // `centerX` égale alors exactement la largeur de ce qui est rendu plus
    // bas, comportement voulu et testé). Mais dès que l'ascendant a
    // D'AUTRES enfants réels (ex. Sarah, sœur de Jonathan) à côté du pivot,
    // centrer sur le couple entier revient à laisser le CONJOINT du pivot
    // (Anne-Karine) peser dans le centrage de l'ascendant au même titre
    // qu'une vraie sœur — exactement ce que `isWideChild` évite déjà côté
    // fratrie (v3, plus haut) ; ici on bascule alors sur `adultX` (le bloc
    // du pivot seul), comme le cas à deux ascendances, pour la même raison
    // (bug utilisateur : Patrick/Josette décalés vers Anne-Karine plutôt que
    // centrés sur Jonathan+Sarah, sur `arbre-importe-2`).
    const singleChildAncestry = hasSingleAncestry && ref.family.children.length <= 1;
    const anchor = singleChildAncestry ? centerX : adultX;
    // Réservation à partir de `anchor` (pas forcément le centre de
    // `selfWidth`) : avec une seule ascendance, `anchor === centerX`, donc
    // `before === after === selfWidth / 2` (symétrique, comportement
    // historique inchangé). Avec deux ascendances, `anchor === adultX` — le
    // pivot n'est alors PAS au centre de son propre couple+enfants
    // (`selfWidth`, centré sur `centerX`) : sans cette asymétrie, la
    // fratrie de CET ascendant (dans la génération encore au-dessus) se
    // voyait réserver une largeur symétrique autour du pivot, sous-évaluant
    // l'espace occupé par le conjoint et les enfants du pivot du côté où
    // ils débordent réellement — chevauchement constaté entre le conjoint
    // du pivot et la fratrie de l'ascendant, positionnés dans la même
    // génération.
    const reserved = new Map<string, ReservedExtent>([
      [
        ref.adult.id,
        {
          before: anchor - (centerX - coupleOnlyWidth / 2),
          after: centerX + coupleOnlyWidth / 2 - anchor,
        },
      ],
    ]);
    const offset = childCenterOffset(ref.family, ref.adult.id, reserved, addParentsFor);
    // Position réelle du couple ascendant une fois placé (son propre
    // `centerX`, PAS `adultX` du pivot ci-dessous) : c'est de là que part
    // visuellement son tronc vers TOUS ses enfants, y compris celui-ci
    // (le pivot). Utiliser `adultX` ici — la position du pivot dans SA
    // PROPRE rangée, un repère totalement différent — détachait le trait de
    // la boîte des ascendants (bug : tronc semblant flotter, non relié aux
    // parents, alors que la ligne vers la fratrie normale de l'ascendant
    // partait bien du bon endroit).
    let ancestorCenterX = anchor - offset;
    // Mesuré une première fois à l'origine (position-indépendante, sert
    // uniquement à connaître SA largeur réelle — fratrie comprise, ce que
    // l'ancien code obtenait déjà via `placed.width` — avant de décider sa
    // position finale) : `ancestorHalfWidth` seule ne verrait que le couple
    // + ses boîtes d'ajout, pas sa fratrie éventuelle côté ascendant.
    // Recalculé (pas `shift`é) au `ancestorCenterX` final ci-dessous : un
    // `shift` aurait re-arrondi des coordonnées (`nextNodePosition`) déjà
    // arrondies à l'origine, produisant un résultat final différent d'un
    // calcul direct au bon centre (constaté : troncs légèrement désaxés).
    const measured = layoutFamily(ref.family, 0, ancestorTopY, reserved, undefined, addParentsFor);
    const halfWidth = Math.max(measured.width / 2, ancestorHalfWidth(ref.family, addParentsFor));
    if (previousAncestor) {
      const minSeparation = previousAncestor.halfWidth + halfWidth + ANCESTOR_MARGIN;
      const distance = ancestorCenterX - previousAncestor.centerX;
      if (Math.abs(distance) < minSeparation) {
        // Le sens du repoussement suit l'ordre des DEUX adultes dans leur
        // couple (`adultX`), pas le signe (potentiellement nul ou instable)
        // de `distance` — sans quoi une convergence exacte (`distance===0`,
        // le cas dégénéré même corrigé ici) pousserait toujours vers la
        // droite, quel que soit l'adulte concerné.
        const direction = adultX >= previousAncestor.adultX ? 1 : -1;
        ancestorCenterX = previousAncestor.centerX + direction * minSeparation;
      }
    }
    const placed = layoutFamily(ref.family, ancestorCenterX, ancestorTopY, reserved, undefined, addParentsFor);
    nodes.push(...placed.nodes);
    edges.push(...placed.edges);
    // Le pivot est rendu "elsewhere" dans `ref.family` (voir plus bas) : son
    // tronc ne passe donc jamais par `busYFor`, ce qui le laisserait sur un
    // palier différent de celui de sa fratrie ascendante (ex. `tante`) — le
    // trait vers le pivot semblerait alors se détacher du palier commun,
    // rejoignant le bug historique que ce même correctif visait à corriger
    // (voir commentaire ci-dessus). On recalcule donc ce palier avec la même
    // formule DE BASE que `busYFor` (sans remontée vers le lien d'union :
    // cette ancre n'existe que pour fixer le POINT DE DÉPART du tronc, pas
    // son palier, qui doit rester identique quel que soit ce point).
    const pivotBusY = (unionAnchorBottomY(ancestorTopY, false) + topY) / 2;
    const pivotTouchesUnionLine = ref.family.adults.length === 2;
    edges.push(
      childTrunkEdge(
        ref.family.key,
        ref.family.adults[0].id,
        ref.adult.id,
        ancestorCenterX,
        unionAnchorBottomY(ancestorTopY, pivotTouchesUnionLine),
        topY,
        pivotTouchesUnionLine,
        pivotBusY,
      ),
    );
    previousAncestor = { centerX: ancestorCenterX, halfWidth, adultX };
  }

  // Enfants : chaque sous-arbre (feuille ou famille emboîtée) est disposé
  // d'après `childPlacement.offsets` (déjà calculé plus haut, avant les
  // ascendants — voir `selfWidth`) : centré sur le couple entier pour les
  // enfants communs, sur le bloc du parent réel pour un enfant issu d'une
  // autre union du fondateur (voir `placeChildrenOffsets`).

  // Abscisse de chaque adulte affiché, par id — pour ancrer le tronc d'un
  // enfant sur son ou ses parent(s) RÉEL(S) (`child.parentIds`, voir
  // `GenealogyChild`) plutôt que sur le centre du couple, quand un enfant
  // fusionné depuis une autre union du fondateur (conjoint non affiché,
  // voir `withMergedChildren`) n'est en réalité l'enfant que d'un seul des
  // deux adultes affichés ici.
  const adultCenterXById = new Map<string, number>(
    adults.map((adult, index) => [
      adult.id,
      coupleX + index * (NODE_WIDTH + coupleGap) + NODE_WIDTH / 2,
    ]),
  );

  // Palier (`busY`) par groupe de parents réels (voir `child.parentIds`) :
  // deux enfants avec le même groupe partagent le même palier (un seul
  // tronc visuel pour eux, comme avant) mais un groupe différent de celui
  // du couple entier reçoit un palier distinct (`BUS_STAGGER`) — sinon,
  // au même palier, leurs segments horizontaux se chevauchent et se
  // confondent en une seule ligne à l'écran (repéré sur "Claire" à trois
  // conjoints, capture d'écran : William, Iliana et Julie semblaient tous
  // reliés au couple affiché alors que seul William l'est réellement).
  const busYByGroup = new Map<string, number>();
  const busYFor = (parentIds: string[] | undefined): number => {
    const key = parentIds && parentIds.length > 0 ? [...parentIds].sort().join(",") : "";
    let busY = busYByGroup.get(key);
    if (busY === undefined) {
      const baseBusY = (unionAnchorBottomY(topY, false) + (topY + GENERATION_GAP)) / 2;
      busY = baseBusY + busYByGroup.size * BUS_STAGGER;
      busYByGroup.set(key, busY);
    }
    return busY;
  };

  for (let i = 0; i < children.length; i += 1) {
    const child = children[i];
    const childX = centerX + childPlacement.offsets[i];
    const childY = topY + GENERATION_GAP;
    if (child.kind === "leaf") {
      nodes.push({
        id: child.person.id,
        x: nextNodePosition(childX - NODE_WIDTH / 2),
        y: nextNodePosition(childY),
        person: child.person,
      });
    } else if (child.kind === "family") {
      // Décale ce sous-arbre pour que le centre du bloc du FONDATEUR
      // (`founderCenter`, voir `measureChild`) atterrisse exactement sur
      // `childX` — jamais le centre géométrique du sous-arbre entier (son
      // `minX`/largeur) : une famille sans ascendants ni boîtes d'ajout est
      // symétrique autour du fondateur (`founderCenter === centre du
      // sous-arbre`), ce qui préserve le comportement précédent dans le cas
      // courant. Mais dès que le conjoint du fondateur a une ascendance
      // (réelle ou virtuelle, boîtes d'ajout) plus large que la sienne, le
      // centre géométrique du couple diverge de la position réelle du
      // fondateur — l'ancrer sur ce centre décalerait le fondateur (et son
      // ascendance réelle, affichée par la famille englobante) par rapport
      // à sa propre fratrie, laissant les boîtes d'ajout du conjoint
      // chevaucher cette ascendance (bug utilisateur : Etienne Denis, sans
      // parent connu, chevauchant Eustache Becu, père de sa femme Anne).
      const dx = childX - childLayouts[i].founderCenter!;
      const placed = shift(childLayouts[i].layout!, dx, childY);
      nodes.push(...placed.nodes);
      edges.push(...placed.edges);
    }
    // "elsewhere" : ni nœud ni arête ici (déjà rendu ailleurs, l'arête vers
    // son ascendant est déjà posée par la boucle des ascendants ci-dessus) —
    // seul l'espace (childX) a été réservé.
    if (child.kind !== "elsewhere") {
      // Enfant scopé à un sous-ensemble des adultes affichés (voir
      // `child.parentIds`) : ancre le tronc sur la moyenne des positions de
      // ses parents réels plutôt que sur le centre du couple entier — sinon
      // le tronc semble relier l'enfant à un conjoint qui n'est pas son
      // parent (fusion multi-conjoints, voir `withMergedChildren`).
      const matchedParentXs = (child.parentIds ?? [])
        .map((id) => adultCenterXById.get(id))
        .filter((x): x is number => x !== undefined);
      const trunkX =
        matchedParentXs.length > 0
          ? matchedParentXs.reduce((sum, x) => sum + x, 0) / matchedParentXs.length
          : centerX;
      const trunkSourceId =
        child.parentIds?.find((id) => adultCenterXById.has(id)) ?? adults[0].id;
      // Sûr de remonter jusqu'au lien d'union seulement si `trunkX` tombe
      // dans l'espace ENTRE les deux cartes du couple entier (0 ou 2 parents
      // réels matchés, jamais 1 seul — l'enfant serait alors scindé sur la
      // carte d'un seul adulte, voir `unionAnchorBottomY`).
      const canTouchUnionLine = adults.length === 2 && matchedParentXs.length !== 1;
      edges.push(
        childTrunkEdge(
          family.key,
          trunkSourceId,
          child.person.id,
          trunkX,
          unionAnchorBottomY(topY, canTouchUnionLine),
          childY,
          canTouchUnionLine,
          busYFor(child.parentIds),
        ),
      );
    }
  }

  // Dimensions finales à partir des extrémités des nœuds posés.
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const node of nodes) {
    minX = Math.min(minX, node.x);
    maxX = Math.max(maxX, node.x + NODE_WIDTH);
    minY = Math.min(minY, node.y);
    maxY = Math.max(maxY, node.y + NODE_HEIGHT);
  }
  if (nodes.length === 0) {
    minX = centerX - NODE_WIDTH / 2;
    maxX = centerX + NODE_WIDTH / 2;
    minY = topY;
    maxY = topY + NODE_HEIGHT;
  }

  return {
    nodes,
    edges,
    width: maxX - minX,
    height: maxY - minY,
    minX,
  };
}

/** Écart horizontal minimal garanti entre deux couples/personnes indépendants
 * d'une même génération, appliqué par `resolveCrossBranchOverlaps` — reprend
 * `SIBLING_GAP` (le plus large des deux écarts déjà en usage ailleurs dans ce
 * fichier) pour rester au moins aussi généreux que l'écartement volontaire
 * déjà produit par `layoutFamily` dans les cas qu'il sait déjà traiter (sans
 * quoi cette passe pourrait resserrer un écart déjà correct). */
const CROSS_BRANCH_MIN_GAP = SIBLING_GAP;

/**
 * Filet de sécurité final contre les chevauchements entre branches
 * INDÉPENDANTES de la mise en page — cas non couvert par `layoutFamily` :
 * deux ascendances rattachées à deux pivots DIFFÉRENTS (ex. les parents de
 * Jonathan et les parents de Claire, son épouse) peuvent atterrir à la même
 * génération (même `y`) sans que rien ne les écarte l'une de l'autre, chacune
 * étant positionnée par un appel récursif distinct qui ignore tout de
 * l'autre (`previousAncestor`, dans `layoutFamily`, ne compare que les DEUX
 * ascendances d'un même couple — jamais deux ascendances de deux couples
 * différents, même adjacents). Repéré sur un arbre réel : les ascendants de
 * Claire (Laurence/Gérard) chevauchaient ceux de Jonathan (Patrick/Josette),
 * pourtant tous deux à la génération -1.
 *
 * Fonctionne en aval du reste de l'algorithme (mute `nodes`/`edges` déjà
 * posés) : regroupe les nœuds par génération (`y`), et à l'intérieur de
 * chaque génération, par couple (arête "union") ou personne seule ; les
 * groupes sont ensuite parcourus de gauche à droite et tout groupe empiétant
 * sur le précédent est repoussé vers la droite. Le repoussement entraîne
 * avec lui tout le groupe et ses PROPRES ascendants (récursivement, via les
 * arêtes "child" dont il est la cible) — jamais ses descendants, déjà
 * positionnés correctement par ailleurs et indépendants de ce chevauchement
 * précis. Les générations sont traitées de la plus BASSE (descendants) à la
 * plus HAUTE (ascendants), afin qu'un repoussement se propageant vers une
 * génération encore ascendante soit déjà reflété quand cette génération est
 * traitée à son tour.
 */
function resolveCrossBranchOverlaps(
  nodes: GenealogyLayoutNode[],
  edges: GenealogyLayoutEdge[],
): void {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));

  const unionPartner = new Map<string, string>();
  for (const edge of edges) {
    if (edge.kind !== "union") continue;
    unionPartner.set(edge.source, edge.target);
    unionPartner.set(edge.target, edge.source);
  }

  // Sources (parents) de chaque nœud via une arête "child" — sert à remonter
  // vers les ascendants d'un groupe, récursivement.
  const parentSourcesByTarget = new Map<string, Set<string>>();
  for (const edge of edges) {
    if (edge.kind !== "child") continue;
    let set = parentSourcesByTarget.get(edge.target);
    if (!set) {
      set = new Set<string>();
      parentSourcesByTarget.set(edge.target, set);
    }
    set.add(edge.source);
  }

  const coupleOf = (id: string): string[] => {
    const partner = unionPartner.get(id);
    return partner ? [id, partner] : [id];
  };

  /** Groupe (couple ou personne seule) plus tous ses ascendants, récursivement. */
  const extendedAncestryOf = (ids: string[]): Set<string> => {
    const result = new Set<string>();
    const queue = [...ids];
    while (queue.length > 0) {
      const current = queue.pop()!;
      if (result.has(current)) continue;
      result.add(current);
      for (const partnerOrSelf of coupleOf(current)) {
        if (!result.has(partnerOrSelf)) queue.push(partnerOrSelf);
      }
      for (const parentId of parentSourcesByTarget.get(current) ?? []) {
        if (!result.has(parentId)) queue.push(parentId);
      }
    }
    return result;
  };

  const rows = new Map<number, GenealogyLayoutNode[]>();
  for (const node of nodes) {
    let row = rows.get(node.y);
    if (!row) {
      row = [];
      rows.set(node.y, row);
    }
    row.push(node);
  }
  // Générations les plus basses (descendants, `y` le plus grand) en premier.
  const sortedRows = [...rows.keys()].sort((a, b) => b - a);

  for (const y of sortedRows) {
    const rowNodes = rows.get(y)!;
    const rowIds = new Set(rowNodes.map((node) => node.id));
    const seen = new Set<string>();
    type Group = { ids: string[]; minX: number; maxX: number };
    const groups: Group[] = [];
    for (const node of rowNodes) {
      if (seen.has(node.id)) continue;
      const partner = unionPartner.get(node.id);
      const ids = partner && rowIds.has(partner) ? [node.id, partner] : [node.id];
      for (const id of ids) seen.add(id);
      const members = ids.map((id) => nodeById.get(id)!);
      groups.push({
        ids,
        minX: Math.min(...members.map((m) => m.x)),
        maxX: Math.max(...members.map((m) => m.x + NODE_WIDTH)),
      });
    }
    groups.sort((a, b) => a.minX - b.minX);

    let rightEdge = -Infinity;
    for (const group of groups) {
      if (group.minX < rightEdge + CROSS_BRANCH_MIN_GAP) {
        const delta = rightEdge + CROSS_BRANCH_MIN_GAP - group.minX;
        const toShift = extendedAncestryOf(group.ids);
        for (const id of toShift) {
          const node = nodeById.get(id);
          if (node) node.x = nextNodePosition(node.x + delta);
        }
        for (const edge of edges) {
          if (edge.kind === "child" && edge.trunk && toShift.has(edge.source)) {
            edge.trunk.x = nextNodePosition(edge.trunk.x + delta);
          }
        }
        group.minX += delta;
        group.maxX += delta;
      }
      rightEdge = Math.max(rightEdge, group.maxX);
    }
  }
}

/**
 * Filet de sécurité final contre la collision de deux troncs partagés
 * (paliers horizontaux, voir `childTrunkEdge`) appartenant à des familles
 * INDÉPENDANTES, situés au même palier ET dont les segments se chevauchent
 * horizontalement — cas non couvert par `resolveCrossBranchOverlaps` (qui ne
 * traite que les collisions de NŒUDS, pas les arêtes elles-mêmes) : bug
 * utilisateur repéré sur l'arbre réel — le tronc de la fratrie ascendante de
 * Josette (Jacky/Sylvestre, enfants de Georges/Jacqueline) et le tronc reliant
 * les parents de Patrick (Robert/Josiane) jusqu'à Patrick lui-même (rendu
 * "elsewhere" dans leur famille) atterrissent tous deux, par construction, au
 * même palier (même formule, même génération) — sans rapport de parenté entre
 * ces deux troncs, leurs segments horizontaux peuvent se chevaucher et se
 * confondre en une seule ligne à l'écran, laissant croire à tort qu'ils
 * partagent un même tronc/une même famille.
 *
 * Fonctionne en aval de tout le reste de l'algorithme (mute `trunk.busY` sur
 * les arêtes déjà posées) : regroupe les troncs par palier (`busY` déjà
 * assigné), puis à l'intérieur de chaque groupe, décale (par paliers de
 * `BUS_STAGGER`) tout tronc dont le segment chevauche horizontalement un
 * tronc déjà traité d'une AUTRE famille (`familyKey` différent — deux troncs
 * de la MÊME famille, eux, peuvent légitimement partager le même palier,
 * voir `childTrunkEdge`). Traité par ordre d'abscisse gauche croissante,
 * quelques paliers de décalage suffisent en pratique (peu de troncs
 * concurrents à une même génération).
 */
function resolveBusTrunkCollisions(
  nodes: GenealogyLayoutNode[],
  edges: GenealogyLayoutEdge[],
): void {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));

  type Segment = { edge: GenealogyLayoutEdge; familyKey: string; x1: number; x2: number };
  const byBusY = new Map<number, Segment[]>();
  for (const edge of edges) {
    if (edge.kind !== "child" || !edge.trunk || !edge.familyKey) continue;
    const target = nodeById.get(edge.target);
    if (!target) continue;
    const targetCenter = target.x + NODE_WIDTH / 2;
    const x1 = Math.min(edge.trunk.x, targetCenter);
    const x2 = Math.max(edge.trunk.x, targetCenter);
    let group = byBusY.get(edge.trunk.busY);
    if (!group) {
      group = [];
      byBusY.set(edge.trunk.busY, group);
    }
    group.push({ edge, familyKey: edge.familyKey, x1, x2 });
  }

  for (const segments of byBusY.values()) {
    segments.sort((a, b) => a.x1 - b.x1);
    const placed: Segment[] = [];
    for (const segment of segments) {
      let busY = segment.edge.trunk!.busY;
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const collides = placed.some(
          (other) =>
            other.familyKey !== segment.familyKey &&
            other.edge.trunk!.busY === busY &&
            other.x1 < segment.x2 &&
            segment.x1 < other.x2,
        );
        if (!collides) break;
        busY += BUS_STAGGER;
      }
      segment.edge.trunk!.busY = busY;
      placed.push(segment);
    }
  }
}

/**
 * Filet de sécurité final : les boîtes « Ajouter le père »/« Ajouter la
 * mère » d'une personne flottent toujours à la même distance qu'un vrai
 * ascendant (voir `.genealogy-add-parents-row`), mais elles ne sont JAMAIS
 * des nœuds de mise en page (habillage CSS pur côté client) — aucun des
 * calculs de largeur qui précèdent (`familyCoupleGap`, `ancestorHalfWidth`,
 * `childCenterOffset`…) ne peut donc garantir avec certitude qu'elles
 * évitent une VRAIE génération d'ascendants indépendante positionnée au
 * même endroit, surtout à travers plusieurs niveaux d'ascendance combinés
 * (bug utilisateur : les boîtes de Pierre Guillon, sans parent connu,
 * chevauchaient Jean Grégoire Leconte/Catherine Lemoyne — les grands-parents
 * de sa femme Rose — l'estimation analytique réduisait le chevauchement sans
 * l'éliminer complètement).
 *
 * Cette passe vérifie donc le résultat FINAL : pour chaque personne dont les
 * boîtes sont ouvertes, si leur empreinte horizontale chevauche un nœud réel
 * exactement une génération au-dessus, décale cette personne (et son
 * conjoint, pour ne jamais séparer un couple) horizontalement — vers
 * l'extérieur du conflit — jusqu'à dégager la génération au-dessus. Répercute
 * ce décalage sur les troncs dont cette personne est la SOURCE (vers ses
 * propres enfants), jamais sur ses descendants eux-mêmes (déjà positionnés
 * correctement par ailleurs, indépendants de ce chevauchement précis — même
 * principe que `resolveCrossBranchOverlaps`).
 */
function resolveAddParentsOverlaps(
  nodes: GenealogyLayoutNode[],
  edges: GenealogyLayoutEdge[],
  addParentsFor?: ReadonlySet<string>,
): void {
  if (!addParentsFor || addParentsFor.size === 0) return;
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const unionPartner = new Map<string, string>();
  for (const edge of edges) {
    if (edge.kind !== "union") continue;
    unionPartner.set(edge.source, edge.target);
    unionPartner.set(edge.target, edge.source);
  }
  const rowsByY = new Map<number, GenealogyLayoutNode[]>();
  for (const node of nodes) {
    let row = rowsByY.get(node.y);
    if (!row) {
      row = [];
      rowsByY.set(node.y, row);
    }
    row.push(node);
  }

  for (const personId of addParentsFor) {
    const node = nodeById.get(personId);
    if (!node) continue;
    const aboveRow = rowsByY.get(node.y - GENERATION_GAP);
    if (!aboveRow || aboveRow.length === 0) continue;
    const boxCenterX = node.x + NODE_WIDTH / 2;
    const boxLeft = boxCenterX - ADD_PARENTS_ROW_WIDTH / 2;
    const boxRight = boxCenterX + ADD_PARENTS_ROW_WIDTH / 2;
    const conflict = aboveRow.find((n) => boxLeft < n.x + NODE_WIDTH && boxRight > n.x);
    if (!conflict) continue;
    const conflictCenter = conflict.x + NODE_WIDTH / 2;
    const direction = boxCenterX >= conflictCenter ? 1 : -1;
    const overlapAmount =
      direction === 1 ? conflict.x + NODE_WIDTH - boxLeft : boxRight - conflict.x;
    const delta = direction * (overlapAmount + ANCESTOR_MARGIN);
    const partner = unionPartner.get(personId);
    const idsToShift = partner ? [personId, partner] : [personId];
    for (const id of idsToShift) {
      const n = nodeById.get(id);
      if (n) n.x = nextNodePosition(n.x + delta);
    }
    for (const edge of edges) {
      if (edge.kind === "child" && edge.trunk && idsToShift.includes(edge.source)) {
        edge.trunk.x = nextNodePosition(edge.trunk.x + delta);
      }
    }
  }
}

/**
 * Convertit la forêt généalogique en nœuds et arêtes positionnés. Les familles
 * de premier niveau sont disposées côte à côte.
 *
 * `addParentsFor` (facultatif) : personnes sans aucun parent connu ni
 * restant à charger dont les boîtes « Ajouter le père »/« Ajouter la mère »
 * sont ouvertes côté client (voir `GenealogyTreeLoader`) — écarte le couple
 * concerné comme s'il s'agissait d'une vraie ascendance, pour que les
 * boîtes de deux conjoints ouvrant chacun les leurs ne se chevauchent pas.
 */
export function layoutGenealogy(
  forest: GenealogyFamily[],
  addParentsFor?: ReadonlySet<string>,
): GenealogyLayout {
  const nodes: GenealogyLayoutNode[] = [];
  const edges: GenealogyLayoutEdge[] = [];
  // `cursorX` est le bord GAUCHE du prochain créneau à réserver (pas un
  // centre) : chaque famille est d'abord MESURÉE à l'origine (`measured`,
  // jetée ensuite) pour connaître sa demi-largeur réelle — `ancestorHalfWidth`
  // comprise, sans quoi une famille racine isolée (fréquente sur un grand
  // arbre affiché en entier) sans aucun parent connu, boîtes d'ajout
  // ouvertes, chevauche la famille racine suivante (largeur du couple ou de
  // la personne seule, bien plus étroite que les deux boîtes d'ajout côte à
  // côte) — puis RECALCULÉE (pas `shift`ée) au centre final : un `shift`
  // aurait re-arrondi (`nextNodePosition`) des coordonnées déjà arrondies à
  // l'origine, produisant un résultat légèrement différent d'un calcul
  // direct au bon centre.
  let cursorX = 0;
  for (const family of forest) {
    const measured = layoutFamily(family, 0, 0, undefined, undefined, addParentsFor);
    const halfWidth = Math.max(measured.width / 2, ancestorHalfWidth(family, addParentsFor));
    const centerX = cursorX + halfWidth;
    const placed = layoutFamily(family, centerX, 0, undefined, undefined, addParentsFor);
    nodes.push(...placed.nodes);
    edges.push(...placed.edges);
    cursorX = centerX + halfWidth + SIBLING_GAP;
  }

  // Déduplication : une personne ne doit jamais fournir qu'un seul nœud (cas
  // de deux enfants d'une même famille de parents fondant chacun une famille).
  const seenNodes = new Set<string>();
  const uniqueNodes = nodes.filter((node) => {
    if (seenNodes.has(node.id)) return false;
    seenNodes.add(node.id);
    return true;
  });

  // Déduplication des arêtes (une paire ne doit jamais relier deux fois les
  // mêmes personnes).
  const seen = new Set<string>();
  const uniqueEdges = edges.filter((edge) => {
    if (seen.has(edge.id)) return false;
    seen.add(edge.id);
    return true;
  });

  resolveCrossBranchOverlaps(uniqueNodes, uniqueEdges);
  resolveBusTrunkCollisions(uniqueNodes, uniqueEdges);
  resolveAddParentsOverlaps(uniqueNodes, uniqueEdges, addParentsFor);

  return { nodes: uniqueNodes, edges: uniqueEdges };
}
