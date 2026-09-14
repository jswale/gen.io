"use client";

// Fork "v3" de `features/genealogy/GenealogyTreeLoader.tsx` (moteur existant,
// non modifié) : reprend le même chargement progressif, mais applique les
// règles de comportement validées en v2 (voir
// docs/ancestry-tree-rendering-rules.md) — parents+fratrie repliés/dépliés
// ensemble, bascule "parents" restreinte à la lignée de sang du pivot,
// changement de pivot avec fil d'Ariane (conjoint additif écarté, voir le
// plan : `layout.ts`, non modifié, suppose partout exactement 2 adultes par
// famille).
//
// Charge et fait grossir progressivement l'arbre généalogique : reçoit la
// fenêtre initiale (n-2/n+2 autour de la personne centrale, déjà calculée
// côté serveur), puis fusionne les extensions demandées au clic sur un bloc
// en bordure. `GenealogyTree` reste un composant de rendu pur ; ce composant
// porte l'état accumulé et les appels réseau.

import { useMemo, useRef, useState } from "react";
import {
  GenealogyTree,
  type BoundaryFlags,
  type ExpandDirection,
} from "./GenealogyTree";
import {
  buildGenealogyForest,
  type GenealogyPerson,
  type GenealogyRelation,
} from "@/lib/domain/genealogy-v3/tree-v3";
import { RELATION_ROLES, RELATION_TYPES } from "@/lib/domain/relations/relation";
import { PersonPopup, type AddMode } from "./PersonPopup";

export type GenealogyNeighborhoodPayload = {
  centerId: string | null;
  persons: GenealogyPerson[];
  relations: GenealogyRelation[];
  boundary: Record<string, BoundaryFlags>;
  totalPersons: number;
};

/**
 * Nombre de générations d'ascendants chargées d'un coup par le bouton
 * « Afficher les parents » (`handleExpand`, direction "ancestors" — envoyé
 * comme `up` à l'API, voir `fetchGenealogyNeighborhood`). À CHAQUE palier
 * remonté, le serveur charge aussi la fratrie des personnes trouvées à ce
 * palier (voir le commentaire de `fetch-neighborhood.ts`) : avec 2 (valeur
 * actuelle), cliquer sur Robert charge donc ses parents ET ses
 * grands-parents, et ce second palier fait apparaître la fratrie de son
 * père/sa mère (ses oncles/tantes) — comportement voulu, calqué sur
 * Ancestry.fr (voir docs/ancestry-tree-rendering-rules.md). Passer à 1
 * limiterait le clic aux seuls parents directs de la personne cliquée, sans
 * ce palier supplémentaire ni la fratrie qu'il entraîne.
 */
const ANCESTOR_EXPAND_DEPTH = 1;

/**
 * Fusionne les indicateurs de frontière d'une extension dans l'état courant.
 * Une extension ne parcourt qu'un seul sens (ancêtres ou descendants) : on ne
 * met donc à jour que ce sens pour les personnes déjà connues, en conservant
 * la valeur déjà établie pour l'autre sens. Sans cela, une extension
 * "ancêtres" pourrait réafficher à tort une icône "descendants" déjà résolue
 * par une extension précédente (son calcul, côté serveur, ignore ce que le
 * client sait déjà par ailleurs).
 */
export function mergeBoundary(
  prev: Record<string, BoundaryFlags>,
  incoming: Record<string, BoundaryFlags>,
  direction: ExpandDirection,
): Record<string, BoundaryFlags> {
  const next = { ...prev };
  for (const [id, flags] of Object.entries(incoming)) {
    const existing = next[id];
    if (!existing) {
      next[id] = flags;
      continue;
    }
    next[id] = {
      hasMoreAncestors:
        direction === "ancestors" ? flags.hasMoreAncestors : existing.hasMoreAncestors,
      hasMoreDescendants:
        direction === "descendants" ? flags.hasMoreDescendants : existing.hasMoreDescendants,
    };
  }
  return next;
}

function initialCenterLabel(initial: GenealogyNeighborhoodPayload): string {
  return (
    initial.persons.find((p) => p.id === initial.centerId)?.displayForm ??
    initial.centerId ??
    ""
  );
}

export function GenealogyTreeLoader({
  treeId,
  initial,
}: {
  treeId: string;
  initial: GenealogyNeighborhoodPayload;
}) {
  const [persons, setPersons] = useState<Map<string, GenealogyPerson>>(
    () => new Map(initial.persons.map((p) => [p.id, p])),
  );
  const [relations, setRelations] = useState<Map<string, GenealogyRelation>>(
    () => new Map(initial.relations.map((r) => [r.id, r])),
  );
  const [boundary, setBoundary] = useState<Record<string, BoundaryFlags>>(
    initial.boundary,
  );
  const [expandingIds, setExpandingIds] = useState<Set<string>>(new Set());
  const [activeSpouseOf, setActiveSpouseOf] = useState<Record<string, string>>({});
  // Une seule bascule pour parents+fratrie (règle observée chez Ancestry.fr :
  // masquer les parents fait disparaître la fratrie avec eux) — le même Set
  // sert aux deux options de `buildGenealogyForest` ci-dessous, plutôt que
  // deux Set indépendants comme dans le moteur existant.
  const [hiddenAncestryFor, setHiddenAncestryFor] = useState<Set<string>>(new Set());
  // Personnes sans aucun parent connu (ni chargé, ni restant à charger) pour
  // qui les boîtes « Ajouter le père »/« Ajouter la mère » sont ouvertes —
  // dernier cran du bouton unique « Afficher les parents » (voir
  // `handleShowParents`), remplace l'ancien bouton « + » d'extension des
  // ascendants dans ce cas précis (aucun ascendant à charger).
  const [addParentsFor, setAddParentsFor] = useState<Set<string>>(new Set());
  const [popupPersonId, setPopupPersonId] = useState<string | null>(null);
  // Mode d'ajout présélectionné à l'ouverture du popup (père/mère) — déclenché
  // par une boîte d'ajout de parent, plutôt que la vue détail par défaut.
  const [popupInitialMode, setPopupInitialMode] = useState<AddMode | null>(null);
  // Initialisée à la valeur de départ : la personne centrale de l'arbre est
  // celle autour de laquelle le voisinage n-2/n+2 INITIAL a été calculé (voir
  // `resolveGenealogyCenter`), pas la dernière personne étendue via
  // `handleExpand` (dont la réponse porte aussi un `centerId`, mais avec un
  // sens différent — le point de départ de CETTE extension précise, jamais
  // utilisé pour mettre à jour cet état). Modifiable explicitement via le
  // popup (« Définir comme personne centrale », voir `PersonPopup`).
  const [centerId, setCenterId] = useState(initial.centerId);
  // Fil d'Ariane des pivots visités, le dernier étant le pivot courant — voir
  // `handleSwitchPivot`. Cliquer une entrée précédente y revient (tronque la
  // liste plutôt que de la vider). Le libellé est capturé au moment du
  // changement de pivot plutôt que résolu depuis `persons` au rendu :
  // `handleSwitchPivot` REMPLACE tout `persons`, l'ancien pivot en disparaît
  // donc si rien ne le relie par le sang au nouveau — chercher son nom dans
  // `persons` après coup renverrait son id brut plutôt que son nom affiché.
  const [breadcrumb, setBreadcrumb] = useState<{ id: string; label: string }[]>(
    initial.centerId
      ? [{ id: initial.centerId, label: initialCenterLabel(initial) }]
      : [],
  );
  const [pivotLoading, setPivotLoading] = useState(false);
  // Demande de recentrage de la vue sur une personne (voir
  // `GenealogyTreeControls.focusRequest`) : émise après toute action qui
  // fait bouger l'arbre (afficher les enfants/parents d'un bloc — ancêtres
  // ou descendants chargés, parents/fratrie ou boîtes d'ajout révélés),
  // sans quoi la personne sur laquelle l'utilisateur vient de cliquer peut
  // se retrouver hors champ après le recalcul de la mise en page (demande
  // utilisateur). `focusToken` incrémente à chaque demande, y compris pour
  // la même personne deux fois de suite, sans quoi un second recentrage
  // identique ne redéclencherait pas l'effet côté `GenealogyTree`.
  const [focusRequest, setFocusRequest] = useState<
    { personId: string; token: number } | undefined
  >(undefined);
  const focusTokenRef = useRef(0);
  function requestFocus(personId: string) {
    focusTokenRef.current += 1;
    setFocusRequest({ personId, token: focusTokenRef.current });
  }

  const forest = useMemo(
    () =>
      buildGenealogyForest([...persons.values()], [...relations.values()], {
        activeSpouseOf,
        hiddenParentsFor: hiddenAncestryFor,
        hiddenSiblingsFor: hiddenAncestryFor,
        // v3 : ancre toujours la forêt sur le pivot affiché (voir
        // `BuildForestOptions.preferredRootId`, tree-v3.ts) — sans quoi
        // déplier des données sans rapport avec lui (ex. les enfants d'un
        // oncle/tante) peut faire basculer la racine "naturelle" choisie par
        // le moteur sur une tout autre branche, reconstruisant toute la
        // forêt autour d'un point d'ancrage différent (bug utilisateur
        // constaté sur `arbre-importe-2` en dépliant les enfants de
        // Sylvestre).
        preferredRootId: centerId ?? undefined,
      }),
    [persons, relations, activeSpouseOf, hiddenAncestryFor, centerId],
  );

  /**
   * Ascendants, descendants, fratrie, oncles/tantes et cousins de `centerId`
   * par le sang — jamais un conjoint. Sert à restreindre la bascule
   * "Afficher les parents" (voir docs/ancestry-tree-rendering-rules.md,
   * section 1).
   *
   * Un simple parcours NON ORIENTÉ des relations PARENT_CHILD serait
   * incorrect : deux personnes ayant un enfant commun (donc conjointes,
   * jamais l'une de l'autre par le sang) deviennent connectées dès qu'on
   * remonte de l'enfant vers SES DEUX parents — un conjoint de `centerId`
   * se retrouverait donc inclus dès que leur enfant partagé apparaît dans le
   * graphe. D'où deux passes strictement dirigées :
   * 1. Ascendants de `centerId` (uniquement parent ← enfant, jamais l'inverse) ;
   * 2. Descendants de CHACUNE des personnes trouvées en (1) (uniquement
   *    parent → enfant) — capte aussi la fratrie, les oncles/tantes et les
   *    cousins (descendants d'un ascendant), mais jamais le conjoint d'un
   *    enfant commun : ajouter un enfant ne remonte pas vers son AUTRE
   *    parent, seule la première passe remonte.
   */
  const bloodlineIds = useMemo(() => {
    const ids = new Set<string>();
    if (!centerId) return ids;
    const parentsOf = new Map<string, Set<string>>();
    const childrenOf = new Map<string, Set<string>>();
    const link = (map: Map<string, Set<string>>, a: string, b: string) => {
      let set = map.get(a);
      if (!set) {
        set = new Set();
        map.set(a, set);
      }
      set.add(b);
    };
    for (const relation of relations.values()) {
      if (relation.type !== RELATION_TYPES.PARENT_CHILD) continue;
      const parentIds = relation.participations
        .filter((p) => p.role === RELATION_ROLES.PARENT)
        .map((p) => p.personId);
      const childIds = relation.participations
        .filter((p) => p.role === RELATION_ROLES.CHILD)
        .map((p) => p.personId);
      for (const parentId of parentIds) {
        for (const childId of childIds) {
          link(parentsOf, childId, parentId);
          link(childrenOf, parentId, childId);
        }
      }
    }

    // Passe 1 — ascendants (+ centerId lui-même).
    ids.add(centerId);
    let frontier = [centerId];
    while (frontier.length > 0) {
      const next: string[] = [];
      for (const id of frontier) {
        for (const parentId of parentsOf.get(id) ?? []) {
          if (!ids.has(parentId)) {
            ids.add(parentId);
            next.push(parentId);
          }
        }
      }
      frontier = next;
    }

    // Passe 2 — descendants de chaque personne trouvée en passe 1 (fratrie,
    // oncles/tantes, cousins, et les propres descendants de `centerId`).
    frontier = [...ids];
    while (frontier.length > 0) {
      const next: string[] = [];
      for (const id of frontier) {
        for (const childId of childrenOf.get(id) ?? []) {
          if (!ids.has(childId)) {
            ids.add(childId);
            next.push(childId);
          }
        }
      }
      frontier = next;
    }

    return ids;
  }, [centerId, relations]);

  function handleSwitchSpouse(personId: string, spouseId: string) {
    setActiveSpouseOf((prev) => ({ ...prev, [personId]: spouseId }));
  }

  /**
   * Conjoint actuellement affiché à côté de `personId` (préférence explicite
   * via `activeSpouseOf`, sinon la première union UNION trouvée). Sert à
   * cacher les parents du conjoint quand on affiche ceux de `personId` (voir
   * `handleToggleVisibility`) : sans ça, les deux ascendances affichées côte
   * à côte au-dessus du couple peuvent se pousser l'une l'autre au point de
   * faire croiser leurs troncs respectifs (une seule hauteur de palier
   * disponible par génération).
   */
  function findActiveSpouseId(personId: string): string | undefined {
    const preferred = activeSpouseOf[personId];
    if (preferred) return preferred;
    for (const relation of relations.values()) {
      if (relation.type !== RELATION_TYPES.UNION) continue;
      const spouseIds = relation.participations
        .filter((p) => p.role === RELATION_ROLES.SPOUSE)
        .map((p) => p.personId);
      if (!spouseIds.includes(personId)) continue;
      const other = spouseIds.find((id) => id !== personId);
      if (other) return other;
    }
    return undefined;
  }

  /**
   * Bascule unique parents+fratrie (v3 : les deux se replient/déplient
   * toujours ensemble, voir `hiddenAncestryFor`) — second paramètre du type
   * `onToggleVisibility` de `GenealogyTree` volontairement omis : cette v3
   * ne l'appelle jamais qu'avec "parents", TypeScript autorise une
   * implémentation qui ignore un paramètre final inutilisé.
   */
  function handleToggleVisibility(personId: string) {
    const wasHidden = hiddenAncestryFor.has(personId);
    setHiddenAncestryFor((prev) => {
      const next = new Set(prev);
      const wasHidden = next.has(personId);
      if (wasHidden) next.delete(personId);
      else next.add(personId);
      if (wasHidden) {
        // On vient de RÉAFFICHER les parents de `personId` : cache ceux de
        // son conjoint s'ils sont affichés, pour éviter la collision entre
        // les deux ascendances (voir commentaire de `findActiveSpouseId`).
        const spouseId = findActiveSpouseId(personId);
        if (spouseId) next.add(spouseId);
      }
      return next;
    });
    if (wasHidden) requestFocus(personId);
  }

  function handleToggleAddParents(personId: string) {
    const wasOpen = addParentsFor.has(personId);
    setAddParentsFor((prev) => {
      const next = new Set(prev);
      if (next.has(personId)) next.delete(personId);
      else next.add(personId);
      return next;
    });
    // Idem : ne recentre qu'à l'OUVERTURE des boîtes d'ajout (elles
    // occupent de la place, ce qui peut décaler la mise en page), pas à leur
    // fermeture.
    if (!wasOpen) requestFocus(personId);
  }

  function handleOpenPopup(personId: string) {
    setPopupInitialMode(null);
    setPopupPersonId(personId);
  }

  function handleAddParent(personId: string, role: "father" | "mother") {
    setPopupInitialMode(role);
    setPopupPersonId(personId);
  }

  async function handleExpand(personId: string, direction: ExpandDirection) {
    setExpandingIds((prev) => new Set(prev).add(personId));
    try {
      const params = new URLSearchParams({
        personId,
        up: direction === "ancestors" ? String(ANCESTOR_EXPAND_DEPTH) : "0",
        down: direction === "descendants" ? "2" : "0",
      });
      const response = await fetch(
        `/api/v1/trees/${treeId}/genealogy?${params.toString()}`,
      );
      if (!response.ok) return;
      const data = (await response.json()) as GenealogyNeighborhoodPayload;

      setPersons((prev) => {
        const next = new Map(prev);
        for (const person of data.persons) next.set(person.id, person);
        return next;
      });
      setRelations((prev) => {
        const next = new Map(prev);
        for (const relation of data.relations) next.set(relation.id, relation);
        return next;
      });
      setBoundary((prev) => mergeBoundary(prev, data.boundary, direction));
      // Les nouveaux blocs chargés redistribuent toute la mise en page :
      // recentre la vue sur la personne cliquée, sans quoi elle peut se
      // retrouver hors champ (demande utilisateur).
      requestFocus(personId);
    } finally {
      setExpandingIds((prev) => {
        const next = new Set(prev);
        next.delete(personId);
        return next;
      });
    }
  }

  /**
   * Change de personne pivot ("Afficher son arbre généalogique") : recharge
   * un voisinage borné n-2/n+2 centré sur `personId` (même route que
   * `handleExpand`/`resolveGenealogyCenter`, réutilisée sans modification —
   * elle accepte déjà un `personId` arbitraire comme nouveau centre) et
   * **remplace** tout l'état accumulé — pas de fusion avec l'ancien pivot,
   * qui disparaît du canevas sauf s'il reste relié par le sang au nouveau
   * (voir docs/ancestry-tree-rendering-rules.md, section "Impact sur l'arbre
   * précédent"). Les états d'affichage (conjoint actif, parents/fratrie
   * masqués) repartent à zéro sur le nouveau pivot — aucune persistance de
   * session, comme documenté.
   */
  async function handleSwitchPivot(personId: string) {
    if (personId === centerId || pivotLoading) return;
    // Capturé AVANT le remplacement de `persons` ci-dessous : `personId` est
    // par construction déjà affiché à l'écran à cet instant (carte cliquée,
    // ou entrée déjà présente dans `breadcrumb`), donc résolvable maintenant
    // — il pourrait ne plus l'être une fois `persons` remplacé (voir
    // commentaire de `breadcrumb` plus haut).
    const label =
      persons.get(personId)?.displayForm ??
      breadcrumb.find((entry) => entry.id === personId)?.label ??
      personId;
    setPivotLoading(true);
    try {
      const params = new URLSearchParams({ personId, up: "2", down: "2" });
      const response = await fetch(`/api/v1/trees/${treeId}/genealogy?${params.toString()}`);
      if (!response.ok) return;
      const data = (await response.json()) as GenealogyNeighborhoodPayload;
      setPersons(new Map(data.persons.map((p) => [p.id, p])));
      setRelations(new Map(data.relations.map((r) => [r.id, r])));
      setBoundary(data.boundary);
      setCenterId(data.centerId);
      setActiveSpouseOf({});
      setHiddenAncestryFor(new Set());
      setAddParentsFor(new Set());
      setBreadcrumb((prev) => {
        const index = prev.findIndex((entry) => entry.id === personId);
        return index === -1 ? [...prev, { id: personId, label }] : prev.slice(0, index + 1);
      });
      // Le changement de pivot remplace tout le graphe affiché : sans
      // recentrage explicite, la vue garde son ancien pan/zoom et peut se
      // retrouver totalement vide (nouveaux nœuds hors champ) — même besoin
      // que `handleExpand`/`handleToggleVisibility` ci-dessus.
      if (data.centerId) requestFocus(data.centerId);
    } finally {
      setPivotLoading(false);
    }
  }

  /**
   * Fusionne une personne/relation créée depuis le popup détail (voir
   * `PersonPopup`, conjoint/enfant/parent/frère-sœur) dans l'état accumulé —
   * même principe que `handleExpand`, mais sans requête réseau (les données
   * viennent directement de la réponse de création). La personne nouvellement
   * créée n'a par construction aucun autre ascendant/descendant en base :
   * `hasMoreAncestors`/`hasMoreDescendants` à `false` reflète l'état réel,
   * pas une valeur par défaut approximative.
   */
  function handlePersonAdded({
    persons: addedPersons,
    relations: addedRelations,
  }: {
    persons: GenealogyPerson[];
    relations: GenealogyRelation[];
  }) {
    setPersons((prev) => {
      const next = new Map(prev);
      for (const person of addedPersons) next.set(person.id, person);
      return next;
    });
    setRelations((prev) => {
      const next = new Map(prev);
      for (const relation of addedRelations) next.set(relation.id, relation);
      return next;
    });
    setBoundary((prev) => {
      const next = { ...prev };
      for (const person of addedPersons) {
        next[person.id] = { hasMoreAncestors: false, hasMoreDescendants: false };
      }
      return next;
    });
  }

  /**
   * Remplace une personne déjà connue par sa version modifiée (voir
   * `PersonPopup`, modification rapide nom/genre/naissance/décès) — pas de
   * nouvelle personne, donc `boundary` ne change pas, contrairement à
   * `handlePersonAdded`.
   */
  function handlePersonEdited(updated: GenealogyPerson) {
    setPersons((prev) => {
      const next = new Map(prev);
      next.set(updated.id, updated);
      return next;
    });
  }

  return (
    <div className="genealogy-loader">
      <GenealogyTree
        forest={forest}
        boundary={boundary}
        expandingIds={expandingIds}
        onExpand={handleExpand}
        spouseAlternatives={forest.spouseAlternatives}
        personById={persons}
        onSwitchSpouse={handleSwitchSpouse}
        hasParents={forest.hasParents}
        parentsToggleHasEffect={forest.parentsToggleHasEffect}
        knownParents={forest.knownParents}
        siblingGroups={forest.siblingGroups}
        hiddenParentsFor={hiddenAncestryFor}
        hiddenSiblingsFor={hiddenAncestryFor}
        onToggleVisibility={handleToggleVisibility}
        bloodlineIds={bloodlineIds}
        addParentsFor={addParentsFor}
        onToggleAddParents={handleToggleAddParents}
        onAddParent={handleAddParent}
        onOpenPopup={handleOpenPopup}
        centerId={centerId ?? undefined}
        focusRequest={focusRequest}
        onSwitchPivot={handleSwitchPivot}
        pivotLoading={pivotLoading}
        breadcrumb={breadcrumb}
        onBreadcrumbClick={handleSwitchPivot}
      />
      {popupPersonId &&
        (() => {
          const popupPerson = persons.get(popupPersonId);
          if (!popupPerson) return null;
          return (
            <PersonPopup
              treeId={treeId}
              person={popupPerson}
              canAddSibling={forest.hasParents.has(popupPersonId)}
              activeSpouseId={findActiveSpouseId(popupPersonId)}
              initialMode={popupInitialMode ?? undefined}
              onClose={() => {
                setPopupPersonId(null);
                setPopupInitialMode(null);
              }}
              onAdded={handlePersonAdded}
              onEdited={handlePersonEdited}
              isCenter={centerId === popupPersonId}
              onCenterChanged={setCenterId}
              onSwitchPivot={(personId) => {
                setPopupPersonId(null);
                setPopupInitialMode(null);
                void handleSwitchPivot(personId);
              }}
            />
          );
        })()}
    </div>
  );
}
