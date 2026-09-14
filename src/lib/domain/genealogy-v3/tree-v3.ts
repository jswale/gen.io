// Représentation généalogique d'un arbre : à partir des personnes (membres)
// et des relations (UNION, PARENT_CHILD), on construit une forêt de familles.
// Chaque famille (couple ou parent seul) est un "pivot" : les enfants sont
// affichés au-dessous, et les familles de parents de ses adultes (quand elles
// existent) sont affichées au-dessus de chaque adulte, reliées par une ligne.
// Le bloc d'une personne n'apparaît qu'une seule fois dans la forêt.
//
// Deux types de familles :
// - hub     : famille autonome (parents des adultes affichés au-dessus) ;
// - chaîne  : famille immergée dans le rang d'enfants d'une autre famille
//             (l'adulte qui la fonde y est déjà représenté).
//
// Une famille de parents référencée par un hub est rendue en "ancêtre"
// (couple sans re-rendre l'enfant qui lui est déjà relié plus bas — mais
// ses frères et sœurs éventuels, eux, restent affichés normalement, en
// feuille ou en famille emboîtée s'ils fondent la leur). Une famille n'est
// jamais placée deux fois, même reliée par plusieurs chemins (plusieurs
// enfants d'une même fratrie qui fondent chacun leur famille) : sans cette
// garantie, un arbre pourtant entièrement relié se fragmenterait en
// plusieurs sous-arbres disjoints.
//
// v3 : fork de `genealogy/tree.ts` (moteur existant, non modifié) — seule
// différence, voir `BuildForestOptions.preferredRootId` et son utilisation
// dans `effectiveRoots` plus bas : la forêt s'ancre toujours sur le pivot
// affiché plutôt que sur une famille choisie par l'ordre d'itération interne
// (`families`, une Map) — ordre qui peut changer pour des raisons sans
// rapport avec le pivot (bug utilisateur : déplier les enfants d'un
// oncle/tante permutait toute la forêt autour d'un autre point d'ancrage).

import { RELATION_ROLES, RELATION_TYPES } from "@/lib/domain/relations/relation";

export type GenealogyPerson = {
  id: string;
  slug: string;
  displayForm: string;
  gender: string;
  /** Prénoms, pour l'affichage sur une ligne dédiée (facultatif). */
  givenNames?: string[];
  /** Parties du nom de famille, pour une ligne dédiée (facultatif). */
  surnameParts?: string[];
  /** Année de naissance, dérivée d'un événement BIRTH (facultatif). */
  birthYear?: number;
  /** Année de décès, dérivée d'un événement DEATH (facultatif). */
  deathYear?: number;
};

export type GenealogyRelation = {
  id: string;
  type: string;
  participations: { personId: string; role: string }[];
};

export type GenealogyChild =
  /** `parentIds` : parent(s) réel(s) de cet enfant PARMI les adultes affichés
   * dans la famille (voir `withMergedChildren`) — sert uniquement à ancrer
   * le tronc du lien parent → enfant sur le(s) bon(s) adulte(s) (`layout.ts`).
   * Omis (ou absent) pour un enfant propre au couple affiché : le tronc part
   * alors du centre du couple, comme avant. Réduit à un seul id pour un
   * enfant fusionné depuis une autre union du fondateur (voir
   * `childrenByParent`) — l'autre parent biologique n'est pas affiché ici,
   * le tronc ne doit donc pointer que vers le fondateur, jamais vers le
   * conjoint actuellement affiché à ses côtés qui n'est pas son parent. */
  | { kind: "leaf"; person: GenealogyPerson; parentIds?: string[] }
  | { kind: "family"; person: GenealogyPerson; family: GenealogyFamily; parentIds?: string[] }
  /** Cet enfant est déjà rendu ailleurs dans l'arbre (c'est le pivot qui a
   * fait remonter cette famille comme ascendant : son propre bloc est
   * affiché plus bas, relié par le lien d'ascendance). Conservé dans la
   * liste — plutôt que simplement omis — pour que la mise en page réserve
   * sa place dans la fratrie à la bonne position ; sans quoi le reste de la
   * fratrie se recentre sur l'emplacement du couple ascendant et chevauche
   * le bloc du pivot, rendu séparément à un autre endroit. */
  | { kind: "elsewhere"; person: GenealogyPerson };

export type GenealogyParentRef = {
  adult: GenealogyPerson;
  family: GenealogyFamily;
};

export type GenealogyFamily = {
  key: string;
  adults: GenealogyPerson[];
  children: GenealogyChild[];
  parents: GenealogyParentRef[];
};

type FamilyAcc = {
  key: string;
  adultIds: string[];
  childIds: string[];
};

export type BuildForestOptions = {
  /**
   * Conjoint actif à afficher pour une personne ayant plusieurs unions
   * connues (clé = personId, valeur = personId du conjoint choisi). Sans
   * préférence explicite, la première union rencontrée est affichée (les
   * autres sont masquées partout, jamais affichées en double).
   */
  activeSpouseOf?: Record<string, string>;
  /** Personnes dont les ascendants (leur lien vers leur famille de parents)
   * sont repliés — bascule purement visuelle, sur des données déjà chargées. */
  hiddenParentsFor?: ReadonlySet<string>;
  /** Personnes dont la fratrie (les autres enfants de leur famille de
   * naissance) est repliée — la personne elle-même et sa propre branche
   * restent affichées. */
  hiddenSiblingsFor?: ReadonlySet<string>;
  /**
   * v3 : personne autour de laquelle ancrer la forêt (le pivot actuellement
   * affiché, `GenealogyTreeLoader.centerId`) — voir `effectiveRoots`
   * ci-dessous. Sans elle (comportement historique), le choix de la famille
   * "racine" dépend de l'ordre d'itération de `families` (Map), lui-même
   * dérivé de l'ordre d'arrivée des relations : ajouter des données sans
   * aucun rapport avec le pivot affiché (ex. déplier les enfants d'un
   * oncle/tante) peut faire apparaître une AUTRE famille "sans enfant fondé"
   * plus tôt dans cet ordre, qui devient alors la nouvelle racine à la place
   * de celle du pivot — reconstruisant toute la forêt autour d'un point
   * d'ancrage différent (bug utilisateur : déplier les enfants de Sylvestre,
   * sur `arbre-importe-2`, permutait Georges/Jacqueline et Robert/Josiane et
   * dispersait la fratrie, alors que rien de ce qui concerne Jonathan,
   * le pivot affiché, n'avait changé).
   */
  preferredRootId?: string;
};

/** `GenealogyFamily[]` enrichi d'informations annexes par personne — reste
 * utilisable comme un simple tableau partout où `GenealogyFamily[]` est
 * attendu. */
export type GenealogyForest = GenealogyFamily[] & {
  /** Conjoints alternatifs connus par personne (autres que celui
   * actuellement affiché) — vide si une seule union est connue. */
  spouseAlternatives: Record<string, string[]>;
  /** Groupe de fratrie complet (frères/sœurs + la personne elle-même, dans
   * l'ordre) pour toute personne ayant au moins un frère ou une sœur connu —
   * stable indépendamment de `hiddenSiblingsFor`, pour que le bouton de
   * bascule (affiché sur le premier de la liste) ne change pas de place
   * quand on l'actionne. */
  siblingGroups: Record<string, string[]>;
  /** Personnes dont le lien vers leurs propres ascendants est détachable
   * (elles ont des parents connus **et** ont elles-mêmes fondé une famille,
   * seul cas où ce lien est un renvoi indépendant vers une autre famille,
   * repliable sans faire disparaître la personne elle-même). Un enfant sans
   * conjoint ni descendance n'a pas de famille propre : ses parents ne sont
   * pas repliables depuis sa propre fiche. */
  hasParents: ReadonlySet<string>;
  /** Personnes ayant des parents connus, qu'elles aient ou non fondé leur
   * propre famille (sur-ensemble de `hasParents`). Un enfant-feuille sans
   * famille propre y figure : ses parents sont déjà affichés au-dessus de
   * lui dans la fratrie, donc ni bouton de bascule ni bouton d'ajout ne
   * doivent apparaître sur sa fiche (voir `PersonBlock.noKnownParents`). */
  knownParents: ReadonlySet<string>;
  /** v3 : sous-ensemble de `hasParents` — personnes pour qui la bascule
   * « Masquer/Afficher les parents » a un effet réel sur ce qui est
   * actuellement affiché. Un lien ascendant (ex. vers Georges/Jacqueline)
   * n'est porté que par UN SEUL de ses enfants fondateurs de famille à la
   * fois (celui dont le chemin a été construit en premier, ex. Josette,
   * atteinte depuis le pivot) : basculer ce même lien depuis un AUTRE de
   * ses enfants (ex. Jacky, dont le propre chemin vers la même famille
   * ascendante a été écarté par la garde anti-doublon `placedFamilies`)
   * n'a alors aucun effet, ni pour l'afficher ni pour le masquer, tant que
   * le porteur actuel (Josette) reste inchangé — le bouton ne doit donc
   * pas être proposé pour Jacky dans ce cas (bug utilisateur : le bouton
   * restait affiché sur Jacky sans jamais rien changer côté ascendants). */
  parentsToggleHasEffect: ReadonlySet<string>;
};

/**
 * Construit la forêt généalogique : chaque famille réunit un couple ou un
 * parent seul avec ses enfants ; la famille des parents de chaque adulte est
 * reliée au-dessus de son bloc (ligne vers les parents). Chaque personne
 * apparaît une seule fois. Une personne mariée plusieurs fois n'affiche
 * qu'**une seule** union à la fois (voir `options.activeSpouseOf`) : les
 * autres unions (et leur descendance) sont masquées partout tant qu'elles ne
 * sont pas choisies — sans quoi une personne ayant fondé deux familles
 * distinctes ferait apparaître l'une d'elles comme une racine isolée,
 * disjointe du reste de l'arbre pourtant relié.
 */
export function buildGenealogyForest(
  persons: GenealogyPerson[],
  relations: GenealogyRelation[],
  options: BuildForestOptions = {},
): GenealogyForest {
  const byId = new Map(persons.map((p) => [p.id, p]));

  const families = new Map<string, FamilyAcc>();
  const childPersons = new Set<string>();

  const ensureFamily = (adultIds: string[]): FamilyAcc => {
    const key = [...adultIds].sort().join(",");
    let family = families.get(key);
    if (!family) {
      family = { key, adultIds: [...adultIds].sort(), childIds: [] };
      families.set(key, family);
    }
    return family;
  };

  // Les parents d'un enfant sont l'union des parents déclarés sur
  // l'ensemble de ses relations PARENT_CHILD (le père et la mère peuvent
  // être reliés chacun par une relation distincte).
  const parentsByChild = new Map<string, Set<string>>();
  for (const relation of relations) {
    if (relation.type !== RELATION_TYPES.PARENT_CHILD) continue;
    const parentIds = relation.participations
      .filter((p) => p.role === RELATION_ROLES.PARENT && byId.has(p.personId))
      .map((p) => p.personId);
    const children = relation.participations
      .filter((p) => p.role === RELATION_ROLES.CHILD && byId.has(p.personId))
      .map((p) => p.personId);
    for (const childId of children) {
      let parents = parentsByChild.get(childId);
      if (!parents) {
        parents = new Set<string>();
        parentsByChild.set(childId, parents);
      }
      for (const parentId of parentIds) parents.add(parentId);
      childPersons.add(childId);
    }
  }

  for (const [childId, parentIds] of parentsByChild) {
    if (parentIds.size === 0) continue;
    const family = ensureFamily([...parentIds]);
    if (!family.childIds.includes(childId)) {
      family.childIds.push(childId);
    }
  }

  // Enfants par parent, tous conjoints confondus (indépendant du couple) :
  // sert uniquement à FUSIONNER, sous le bloc affichant un fondateur (racine
  // ou famille emboîtée), les enfants issus de ses unions non affichées —
  // sans jamais afficher plusieurs conjoints en même temps (voir
  // `activeSpouseOf` plus bas, inchangé) ni toucher à la résolution
  // ascendante (`families`/`birthFamilyOf`, qui reste strictement scopée au
  // couple biologique réel). Demande utilisateur (captures d'écran) : une
  // personne mariée plusieurs fois doit afficher TOUS ses enfants ensemble,
  // quel que soit le conjoint actuellement affiché à ses côtés.
  const childrenByParent = new Map<string, string[]>();
  for (const [childId, parentIds] of parentsByChild) {
    for (const parentId of parentIds) {
      let list = childrenByParent.get(parentId);
      if (!list) {
        list = [];
        childrenByParent.set(parentId, list);
      }
      if (!list.includes(childId)) list.push(childId);
    }
  }

  for (const relation of relations) {
    if (relation.type !== RELATION_TYPES.UNION) continue;
    const spouses = relation.participations
      .filter((p) => p.role === RELATION_ROLES.SPOUSE && byId.has(p.personId))
      .map((p) => p.personId);
    if (spouses.length !== 2) continue;
    ensureFamily(spouses);
  }

  // Famille d'origine de chaque personne (celle où elle est enfant).
  const birthFamilyOf = new Map<string, string>();
  for (const family of families.values()) {
    for (const childId of family.childIds) {
      if (!birthFamilyOf.has(childId)) birthFamilyOf.set(childId, family.key);
    }
  }

  // Groupes de fratrie (stables, indépendants de hiddenSiblingsFor) : pour
  // chaque famille d'au moins deux enfants, tous ses enfants partagent le
  // même groupe (la liste complète, dans l'ordre).
  const siblingGroups: Record<string, string[]> = {};
  for (const family of families.values()) {
    if (family.childIds.length < 2) continue;
    for (const childId of family.childIds) {
      siblingGroups[childId] = family.childIds;
    }
  }

  const hiddenParentsFor = options.hiddenParentsFor ?? new Set<string>();
  const hiddenSiblingsFor = options.hiddenSiblingsFor ?? new Set<string>();

  // Famille fondée par chaque personne (celle dont elle est adulte) : par
  // défaut la première union rencontrée. `allAdultFamilyKeysOf` retient
  // toutes les unions connues par personne, pour détecter les mariages
  // multiples.
  const adultFamiliesOf = new Map<string, string>();
  const allAdultFamilyKeysOf = new Map<string, string[]>();
  for (const family of families.values()) {
    for (const adultId of family.adultIds) {
      if (!adultFamiliesOf.has(adultId)) adultFamiliesOf.set(adultId, family.key);
      const keys = allAdultFamilyKeysOf.get(adultId);
      if (keys) keys.push(family.key);
      else allAdultFamilyKeysOf.set(adultId, [family.key]);
    }
  }

  // Conjoint actif : pour toute personne ayant plusieurs unions connues, on
  // retient l'union choisie (préférence explicite ou, à défaut, la première
  // rencontrée) et on marque les autres comme masquées **partout** — jamais
  // affichées simultanément, jamais comme racine isolée.
  const suppressedFamilyKeys = new Set<string>();
  const spouseAlternatives: Record<string, string[]> = {};
  for (const [personId, keys] of allAdultFamilyKeysOf) {
    if (keys.length < 2) continue;
    const preferredSpouseId = options.activeSpouseOf?.[personId];
    const preferredKey = preferredSpouseId
      ? keys.find((key) => families.get(key)!.adultIds.includes(preferredSpouseId))
      : undefined;
    const chosenKey = preferredKey ?? adultFamiliesOf.get(personId)!;
    adultFamiliesOf.set(personId, chosenKey);
    for (const key of keys) {
      if (key !== chosenKey) suppressedFamilyKeys.add(key);
    }
    spouseAlternatives[personId] = [
      ...new Set(
        keys
          .filter((key) => key !== chosenKey)
          .flatMap((key) => families.get(key)!.adultIds.filter((id) => id !== personId)),
      ),
    ];
  }

  // Une famille est "ancêtre" si un de ses enfants est lui-même adulte
  // (fondateur) d'une autre famille : elle sera rendue au-dessus du bloc de
  // l'enfant (parents), pas comme racine. Les autres familles sont des
  // "pivots" racines : elles développent leurs enfants au-dessous et
  // attachent leurs ancêtres au-dessus.
  const isAncestorOfFamily = new Set<string>();
  for (const family of families.values()) {
    for (const childId of family.childIds) {
      const adultFamilyKey = adultFamiliesOf.get(childId);
      if (adultFamilyKey) isAncestorOfFamily.add(family.key);
    }
  }

  // Familles de parents (ancêtres) à afficher au-dessus, calculées pour
  // chaque famille (pivot ou ancêtre : un ancêtre remonte aussi les siens).
  const parentsRefsOf = new Map<string, { adultId: string; key: string }[]>();
  for (const family of families.values()) {
    const refs: { adultId: string; key: string }[] = [];
    for (const adultId of family.adultIds) {
      const birth = birthFamilyOf.get(adultId);
      if (birth && birth !== family.key) refs.push({ adultId, key: birth });
    }
    parentsRefsOf.set(family.key, refs);
  }

  // Une famille est "placée" dès qu'elle a été rendue quelque part (racine,
  // enfant emboîté ou ancêtre attaché) : garantit qu'elle n'apparaît jamais
  // deux fois, quel que soit le nombre de chemins qui y mènent (plusieurs
  // enfants d'une même fratrie peuvent chacun fonder leur propre famille —
  // sans ce garde-fou, chacun devenait sa propre racine isolée, fragmentant
  // un arbre pourtant entièrement relié en plusieurs sous-arbres disjoints).
  // Les unions non choisies (conjoint non actif) démarrent déjà "placées" :
  // jamais nichées, jamais racines, comme si elles n'existaient pas tant
  // qu'elles ne sont pas choisies.
  const placedFamilies = new Set<string>(suppressedFamilyKeys);

  // Famille du pivot affiché (voir `preferredRootId` plus bas), forcée comme
  // racine AVANT que le reste de la forêt ne soit construit. Si un autre
  // chemin, sans rapport avec le pivot (ex. la fratrie d'un grand-parent
  // développée ailleurs), s'avère relier cette même famille à un autre
  // endroit de la forêt — alors qu'elle a été mise de côté comme racine
  // séparée avant que ce chemin ne soit découvert — `childrenOf` la démonte
  // de `effectiveRoots` et la niche à cet endroit à la place (voir plus
  // bas) : sans cela, la forêt se fragmente en deux arbres disjoints alors
  // que les données sont en réalité entièrement reliées (bug utilisateur :
  // masquer les parents de Jonathan après avoir développé la fratrie de
  // Jacky faisait apparaître Jonathan comme un second arbre détaché).
  let preferredRootKey: string | undefined;
  let preferredRootFamilyRef: GenealogyFamily | undefined;

  // v3 : adultes dont le lien vers leurs propres ascendants attacherait
  // effectivement une famille (pas encore placée par un autre chemin) si
  // `hiddenParentsFor` ne le masquait pas — voir `GenealogyForest.parentsToggleHasEffect`,
  // peuplé à chaque évaluation de `refs` dans `buildGenealogyFamily`.
  const wouldAttachParentsFor = new Set<string>();

  // Générations descendantes : un enfant qui fonde lui-même une famille la
  // développe au-dessous (emboîtement) ; sinon feuille. `cameFromChildId`
  // est l'enfant déjà représenté plus bas comme pivot (cette famille n'est
  // affichée que comme ses ancêtres) : il est conservé en entrée "elsewhere"
  // (pas simplement omis) à sa position d'origine — la mise en page réserve
  // ainsi sa vraie place dans la fratrie sans re-dessiner son bloc, déjà
  // rendu plus bas. Toujours inclus, même sous hiddenSiblingsFor (c'est une
  // réservation de place, pas un affichage de fratrie). Les autres enfants
  // restent affichés normalement (feuille ou famille emboîtée), sauf
  // bascule explicite (hiddenSiblingsFor).
  const childrenOf = (
    family: FamilyAcc,
    cameFromChildId?: string,
  ): GenealogyChild[] => {
    // « Cacher la fratrie » d'une personne : ne garde que les enfants qui
    // ont eux-mêmes demandé à rester visibles (celui qui bascule reste
    // affiché avec sa propre branche ; les autres, non concernés par la
    // bascule, disparaissent). Sans personne concernée dans cette famille,
    // tout le monde reste affiché normalement.
    const selfVisible = family.childIds.filter((id) => hiddenSiblingsFor.has(id));
    const hideOthers = selfVisible.length > 0;

    const children: GenealogyChild[] = [];
    const emittedFamilies = new Set<string>();
    for (const childId of family.childIds) {
      const person = byId.get(childId);
      if (!person) continue;
      if (childId === cameFromChildId) {
        children.push({ kind: "elsewhere", person });
        continue;
      }
      const adultFamilyKey = adultFamiliesOf.get(childId);
      if (hideOthers && !selfVisible.includes(childId)) {
        // Cet enfant caché fonde peut-être sa propre famille (conjoint,
        // descendance) : il faut quand même la marquer « placée », sans la
        // rendre, sans quoi elle échappe à la boucle des racines
        // (`effectiveRoots`) et réapparaît comme un arbre disjoint, détaché
        // du reste — alors qu'elle doit être entièrement invisible, pas
        // simplement déplacée ailleurs.
        if (adultFamilyKey !== undefined && !placedFamilies.has(adultFamilyKey)) {
          buildGenealogyFamily(adultFamilyKey);
        }
        continue;
      }
      const canNest =
        adultFamilyKey !== undefined &&
        !emittedFamilies.has(adultFamilyKey) &&
        !placedFamilies.has(adultFamilyKey);
      if (canNest && adultFamilyKey) {
        emittedFamilies.add(adultFamilyKey);
        children.push({
          kind: "family",
          person,
          family: withMergedChildren(buildGenealogyFamily(adultFamilyKey), [person.id]),
        });
        continue;
      }
      if (
        adultFamilyKey !== undefined &&
        adultFamilyKey === preferredRootKey &&
        preferredRootFamilyRef &&
        !emittedFamilies.has(adultFamilyKey)
      ) {
        // La famille de ce fondateur avait été forcée comme racine du pivot
        // (voir `preferredRootKey` ci-dessus) avant qu'on découvre, ici,
        // qu'un autre chemin la relie en réalité au reste de la forêt : on
        // la retire de `effectiveRoots` et on la niche à cet endroit.
        emittedFamilies.add(adultFamilyKey);
        const rootIndex = effectiveRoots.indexOf(preferredRootFamilyRef);
        if (rootIndex !== -1) effectiveRoots.splice(rootIndex, 1);
        children.push({ kind: "family", person, family: preferredRootFamilyRef });
        preferredRootFamilyRef = undefined;
        continue;
      }
      if (adultFamilyKey !== undefined && placedFamilies.has(adultFamilyKey)) {
        // Cette famille est déjà rendue ailleurs (chemin redondant vers un
        // fondateur déjà placé) : réserver sa place sans redessiner son
        // bloc, comme pour `cameFromChildId` plus haut — sans quoi elle
        // serait silencieusement retirée par `pruneLeaves` plus bas et
        // laisserait un trou dans la fratrie.
        children.push({ kind: "elsewhere", person });
        continue;
      }
      children.push({ kind: "leaf", person });
    }
    return children;
  };

  /**
   * Fusionne, sous un bloc fondateur déjà construit (famille racine ou
   * famille emboîtée), les enfants issus des unions de `founderIds` qui
   * n'apparaissent pas déjà dans `family.children` — ceux du (ou des)
   * conjoint(s) non affiché(s) (voir `childrenByParent`). Un enfant ajouté
   * qui fonde lui-même une famille non encore placée est développé comme
   * famille emboîtée (mêmes règles que `childrenOf`) ; sinon comme feuille.
   * N'affecte QUE le rang « enfants » : ne touche jamais aux ascendants
   * (`family.parents`, résolus indépendamment via le couple biologique réel).
   */
  const withMergedChildren = (
    family: GenealogyFamily,
    founderIds: string[],
  ): GenealogyFamily => {
    const existingIds = new Set(family.children.map((child) => child.person.id));
    const extra: GenealogyChild[] = [];
    for (const founderId of founderIds) {
      for (const childId of childrenByParent.get(founderId) ?? []) {
        if (existingIds.has(childId)) continue;
        existingIds.add(childId);
        const person = byId.get(childId);
        if (!person) continue;
        const childFamilyKey = adultFamiliesOf.get(childId);
        if (childFamilyKey !== undefined && !placedFamilies.has(childFamilyKey)) {
          extra.push({
            kind: "family",
            person,
            family: withMergedChildren(buildGenealogyFamily(childFamilyKey), [childId]),
            parentIds: [founderId],
          });
        } else {
          extra.push({ kind: "leaf", person, parentIds: [founderId] });
        }
      }
    }
    if (extra.length === 0) return family;
    return { ...family, children: [...family.children, ...extra] };
  };

  // Construction récursive : les enfants-familles sont des pivots emboîtés ;
  // les parents (ancêtres) sont attachés via `parents`. Les boucles de
  // données aberrantes sont interrompues par la garde anti-cycle.
  const built = new Map<string, GenealogyFamily>();
  const building = new Set<string>();
  const buildGenealogyFamily = (
    key: string,
    cameFromChildId?: string,
  ): GenealogyFamily => {
    const cached = built.get(key);
    if (cached) return cached;
    const acc = families.get(key);
    if (!acc) throw new Error(`Famille inconnue : ${key}`);
    if (building.has(key)) {
      // protection anti-cycle : la famille est rendue sans ses liants
      return { key, adults: acc.adultIds.map((id) => byId.get(id)!), children: [], parents: [] };
    }
    building.add(key);
    placedFamilies.add(key);
    const refs: { adult: GenealogyPerson; family: GenealogyFamily }[] = [];
    for (const ref of parentsRefsOf.get(key) ?? []) {
      // Une famille déjà placée ailleurs (ex. via la fratrie d'un autre
      // adulte) n'est pas réattachée une seconde fois au-dessus — vrai
      // indépendamment de `hiddenParentsFor` pour CET adulte : c'est
      // précisément ce qui détermine si basculer SON lien aurait un effet
      // (voir `wouldAttachParentsFor`/`parentsToggleHasEffect` plus bas).
      if (placedFamilies.has(ref.key)) continue;
      wouldAttachParentsFor.add(ref.adultId);
      // « Cacher les parents » d'un adulte replie son lien vers ses propres
      // ascendants (bascule purement visuelle, par personne).
      if (hiddenParentsFor.has(ref.adultId)) continue;
      refs.push({ adult: byId.get(ref.adultId)!, family: buildGenealogyFamily(ref.key, ref.adultId) });
    }
    const family: GenealogyFamily = {
      key,
      adults: acc.adultIds.map((id) => byId.get(id)!),
      children: childrenOf(acc, cameFromChildId),
      parents: refs,
    };
    building.delete(key);
    built.set(key, family);
    return family;
  };

  const effectiveRoots: GenealogyFamily[] = [];
  // v3 : construit D'ABORD la racine du pivot affiché (voir
  // `BuildForestOptions.preferredRootId`), avant la boucle générique
  // ci-dessous — celle-ci, inchangée, continue de couvrir les familles sans
  // rapport avec le pivot (fratries paternelle/maternelle non reliées à lui,
  // etc.) : `placedFamilies` (déjà mis à jour par la construction ci-dessus)
  // les empêche simplement d'être choisies une seconde fois comme racine.
  // La famille du pivot (celle qu'il a fondée, ou à défaut sa famille de
  // naissance s'il n'a fondé aucune famille propre) sert toujours de racine,
  // que la boucle générique l'aurait ou non choisie de toute façon — c'est
  // précisément ce qui la rend stable face à des changements sans rapport
  // avec le pivot (voir le commentaire de `preferredRootId`).
  if (options.preferredRootId !== undefined) {
    const key =
      adultFamiliesOf.get(options.preferredRootId) ?? birthFamilyOf.get(options.preferredRootId);
    if (key !== undefined && !placedFamilies.has(key)) {
      preferredRootKey = key;
      const root = buildGenealogyFamily(key);
      const merged = withMergedChildren(root, root.adults.map((adult) => adult.id));
      preferredRootFamilyRef = merged;
      effectiveRoots.push(merged);
    }
  }
  for (const family of families.values()) {
    if (isAncestorOfFamily.has(family.key)) continue;
    if (placedFamilies.has(family.key)) continue;
    const root = buildGenealogyFamily(family.key);
    effectiveRoots.push(withMergedChildren(root, root.adults.map((adult) => adult.id)));
  }

  // v3 : une famille encore présente dans `effectiveRoots` à ce stade, en
  // plus de celle du pivot, peut être un second arbre réellement disjoint
  // des données (ex. une toute autre lignée chargée via « Afficher tout »,
  // sans aucun lien de sang ni d'alliance avec le pivot) — légitime, il en
  // existe potentiellement beaucoup dans ce cas. Mais elle peut aussi être
  // une branche qui, sans les bascules `hiddenParentsFor`/`hiddenSiblingsFor`
  // actuelles, SERAIT reliée au pivot (ex. masquer les parents de Jacky ET
  // ceux de Jonathan coupe les deux seuls chemins qui relient la famille de
  // Jacky à celle de Jonathan, pourtant de même lignée) : le remontage
  // tenté par `childrenOf` plus haut (voir `preferredRootFamilyRef`) ne
  // fonctionne que si au moins un chemin reste ouvert ; si tous les chemins
  // sont fermés, cette famille reste une seconde racine, disjointe, ce que
  // l'affichage ne doit jamais montrer (contrairement au cas d'une lignée
  // vraiment étrangère). On la distingue ici en reparcourant le graphe
  // complet des familles SANS tenir compte des bascules de visibilité : une
  // famille ainsi atteignable depuis le pivot est de la même lignée reliée
  // — simplement masquée pour l'instant — et doit rester invisible plutôt
  // que réapparaître comme un arbre détaché.
  // Ne s'applique que si la racine du pivot est encore une entrée séparée de
  // `effectiveRoots` (voir `preferredRootFamilyRef`) : si elle a déjà été
  // démontée et nichée ailleurs par `childrenOf` ci-dessus, le remontage a
  // réussi et la forêt est déjà connexe — il ne faut alors rien élaguer,
  // sans quoi on supprimerait l'unique arbre restant (celui qui contient
  // justement le pivot, remonté à l'intérieur).
  if (preferredRootKey !== undefined && preferredRootFamilyRef !== undefined) {
    const reachableFromPivot = new Set<string>([preferredRootKey]);
    const queue = [preferredRootKey];
    while (queue.length > 0) {
      const key = queue.pop()!;
      const acc = families.get(key);
      if (!acc) continue;
      for (const adultId of acc.adultIds) {
        const birth = birthFamilyOf.get(adultId);
        if (birth !== undefined && !reachableFromPivot.has(birth)) {
          reachableFromPivot.add(birth);
          queue.push(birth);
        }
      }
      for (const childId of acc.childIds) {
        const founded = adultFamiliesOf.get(childId);
        if (founded !== undefined && !reachableFromPivot.has(founded)) {
          reachableFromPivot.add(founded);
          queue.push(founded);
        }
      }
    }
    for (let i = effectiveRoots.length - 1; i >= 0; i -= 1) {
      const root = effectiveRoots[i]!;
      if (root.key !== preferredRootKey && reachableFromPivot.has(root.key)) {
        effectiveRoots.splice(i, 1);
      }
    }
  }

  // Garantie finale : un bloc ne doit jamais apparaître deux fois. Une
  // personne déjà rendue comme adulte est retirée des enfants-feuilles.
  const adultIds = new Set<string>();
  const collectAdults = (families: GenealogyFamily[]) => {
    for (const family of families) {
      for (const adult of family.adults) adultIds.add(adult.id);
      collectAdults(family.parents.map((ref) => ref.family));
      collectAdults(
        family.children
          .filter((child) => child.kind === "family")
          .map((child) => child.family),
      );
    }
  };
  collectAdults(effectiveRoots);
  const pruneLeaves = (families: GenealogyFamily[]) => {
    for (const family of families) {
      family.children = family.children.filter(
        (child) =>
          child.kind === "family" ||
          child.kind === "elsewhere" ||
          !adultIds.has(child.person.id),
      );
      pruneLeaves(family.parents.map((ref) => ref.family));
      pruneLeaves(
        family.children
          .filter((child) => child.kind === "family")
          .map((child) => child.family),
      );
    }
  };
  pruneLeaves(effectiveRoots);

  // Éligibilité de la bascule « parents » (indépendante de
  // hiddenParentsFor, qui n'affecte que ce qui est effectivement rendu, pas
  // qui a le droit de basculer).
  const hasParents = new Set<string>();
  for (const adultId of adultFamiliesOf.keys()) {
    if (birthFamilyOf.has(adultId)) hasParents.add(adultId);
  }
  const knownParents = new Set(birthFamilyOf.keys());
  // v3 : voir `GenealogyForest.parentsToggleHasEffect` — sous-ensemble de
  // `hasParents` restreint à `wouldAttachParentsFor` (peuplé pendant la
  // construction ci-dessus).
  const parentsToggleHasEffect = new Set(
    [...hasParents].filter((adultId) => wouldAttachParentsFor.has(adultId)),
  );

  return Object.assign(effectiveRoots, {
    spouseAlternatives,
    siblingGroups,
    hasParents,
    knownParents,
    parentsToggleHasEffect,
  });
}