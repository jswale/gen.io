"use client";

// Charge et fait grossir progressivement l'arbre généalogique (itération 15) :
// reçoit la fenêtre initiale (n-2/n+2 autour de la personne centrale, déjà
// calculée côté serveur), puis fusionne les extensions demandées au clic sur
// un bloc en bordure. `GenealogyTree` reste un composant de rendu pur ; ce
// composant porte l'état accumulé et les appels réseau.

import { useMemo, useRef, useState } from "react";
import {
  GenealogyTree,
  type BoundaryFlags,
  type ExpandDirection,
  type VisibilityDirection,
} from "./GenealogyTree";
import {
  buildGenealogyForest,
  type GenealogyPerson,
  type GenealogyRelation,
} from "@/lib/domain/genealogy/tree";
import { RELATION_ROLES, RELATION_TYPES } from "@/lib/domain/relations/relation";
import { messages } from "@/i18n/messages";
import { Button } from "@/features/ui/Button";
import { PersonPopup, type AddMode } from "./PersonPopup";

export type GenealogyNeighborhoodPayload = {
  centerId: string | null;
  persons: GenealogyPerson[];
  relations: GenealogyRelation[];
  boundary: Record<string, BoundaryFlags>;
  totalPersons: number;
};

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
  const [totalPersons, setTotalPersons] = useState(initial.totalPersons);
  const [loadingAll, setLoadingAll] = useState(false);
  const [activeSpouseOf, setActiveSpouseOf] = useState<Record<string, string>>({});
  const [hiddenParentsFor, setHiddenParentsFor] = useState<Set<string>>(new Set());
  const [hiddenSiblingsFor, setHiddenSiblingsFor] = useState<Set<string>>(new Set());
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
        hiddenParentsFor,
        hiddenSiblingsFor,
      }),
    [persons, relations, activeSpouseOf, hiddenParentsFor, hiddenSiblingsFor],
  );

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

  function handleToggleVisibility(personId: string, direction: VisibilityDirection) {
    if (direction === "siblings") {
      const wasHidden = hiddenSiblingsFor.has(personId);
      setHiddenSiblingsFor((prev) => {
        const next = new Set(prev);
        if (next.has(personId)) next.delete(personId);
        else next.add(personId);
        return next;
      });
      // On ne recentre que quand la fratrie vient d'être AFFICHÉE (pas
      // masquée) : c'est l'apparition de nouveaux blocs qui fait bouger
      // l'arbre au point de perdre `personId` hors champ (demande
      // utilisateur), pas sa disparition.
      if (wasHidden) requestFocus(personId);
      return;
    }
    const wasHidden = hiddenParentsFor.has(personId);
    setHiddenParentsFor((prev) => {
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
        up: direction === "ancestors" ? "2" : "0",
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

  async function handleLoadAll() {
    setLoadingAll(true);
    try {
      const response = await fetch(`/api/v1/trees/${treeId}/genealogy?all=1`);
      if (!response.ok) return;
      const data = (await response.json()) as GenealogyNeighborhoodPayload;
      // Réponse exhaustive et faisant autorité : remplace l'état accumulé
      // au lieu de le fusionner (pas de fusion directionnelle à faire ici).
      setPersons(new Map(data.persons.map((p) => [p.id, p])));
      setRelations(new Map(data.relations.map((r) => [r.id, r])));
      setBoundary(data.boundary);
      setTotalPersons(data.totalPersons);
    } finally {
      setLoadingAll(false);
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
    setTotalPersons((prev) => prev + addedPersons.length);
  }

  /**
   * Remplace une personne déjà connue par sa version modifiée (voir
   * `PersonPopup`, modification rapide nom/genre/naissance/décès) — pas de
   * nouvelle personne, donc ni `totalPersons` ni `boundary` ne changent,
   * contrairement à `handlePersonAdded`.
   */
  function handlePersonEdited(updated: GenealogyPerson) {
    setPersons((prev) => {
      const next = new Map(prev);
      next.set(updated.id, updated);
      return next;
    });
  }

  const hasMore = persons.size < totalPersons;

  return (
    <div className="genealogy-loader">
      {hasMore && (
        <Button
          variant="ghost"
          onClick={handleLoadAll}
          disabled={loadingAll}
          data-testid="genealogy-load-all"
          className="genealogy-load-all-btn"
        >
          {loadingAll
            ? messages.trees.genealogyLoadingAll
            : messages.trees.genealogyLoadAll.replace("{count}", String(totalPersons))}
        </Button>
      )}
      <GenealogyTree
        forest={forest}
        boundary={boundary}
        expandingIds={expandingIds}
        onExpand={handleExpand}
        spouseAlternatives={forest.spouseAlternatives}
        personById={persons}
        onSwitchSpouse={handleSwitchSpouse}
        hasParents={forest.hasParents}
        knownParents={forest.knownParents}
        siblingGroups={forest.siblingGroups}
        hiddenParentsFor={hiddenParentsFor}
        hiddenSiblingsFor={hiddenSiblingsFor}
        onToggleVisibility={handleToggleVisibility}
        addParentsFor={addParentsFor}
        onToggleAddParents={handleToggleAddParents}
        onAddParent={handleAddParent}
        onOpenPopup={handleOpenPopup}
        centerId={centerId ?? undefined}
        focusRequest={focusRequest}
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
            />
          );
        })()}
    </div>
  );
}
