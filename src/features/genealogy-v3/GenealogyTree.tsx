"use client";

// Fork "v3" de `features/genealogy/GenealogyTree.tsx` (moteur existant, non
// modifié) : mêmes cartes/icônes/tronc, mais règles de comportement issues
// de la v2 (docs/ancestry-tree-rendering-rules.md) — bouton parents+fratrie
// unique, restreint à la lignée de sang du pivot (`bloodlineIds`), fil
// d'Ariane, bouton par carte "Afficher son arbre généalogique"
// (`onSwitchPivot`). Conjoint additif écarté (voir le plan) : `layout.ts`,
// réutilisé sans modification, suppose partout exactement 2 adultes par
// famille — `SwitchSpouseButton` reste donc inchangé (conjoint unique).

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Mars,
  Venus,
  User,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Star,
  Plus,
} from "lucide-react";
import {
  BaseEdge,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type EdgeTypes,
  type Node,
  type NodeProps,
  type NodeTypes,
} from "@xyflow/react";
import { messages } from "@/i18n/messages";
import {
  layoutGenealogy,
  NODE_HEIGHT,
  NODE_WIDTH,
  type GenealogyLayoutEdge,
  type GenealogyLayoutNode,
} from "@/lib/domain/genealogy-v3/layout-v3";
import type {
  GenealogyFamily,
  GenealogyPerson,
} from "@/lib/domain/genealogy-v3/tree-v3";
import type { BoundaryFlags } from "@/lib/domain/genealogy/neighborhood";

export type ExpandDirection = "ancestors" | "descendants";
export type VisibilityDirection = "parents" | "siblings";
export type { BoundaryFlags };

export type SpouseAlternative = { id: string; name: string };

type GenealogyFlowData = {
  person: GenealogyPerson;
  boundary?: BoundaryFlags;
  expanding?: boolean;
  onExpand?: (personId: string, direction: ExpandDirection) => void;
  spouseAlternatives?: SpouseAlternative[];
  onSwitchSpouse?: (personId: string, spouseId: string) => void;
  hasParents?: boolean;
  /** v3 : vrai si basculer la visibilité des parents de cette personne a un
   * effet réel sur ce qui est actuellement affiché (voir
   * `GenealogyForest.parentsToggleHasEffect`) — sous-condition de
   * `hasParents` : le bouton n'est proposé QUE si les deux sont vrais.
   * Défaut à `true` pour la rétro-compatibilité (contrôleur qui ne la
   * fournit pas). */
  parentsToggleHasEffect?: boolean;
  /** Vrai si des parents sont connus pour cette personne, qu'elle ait ou non
   * fondé sa propre famille (sur-ensemble de `hasParents`) — voir
   * `PersonBlock.noKnownParents`. */
  knownParents?: boolean;
  canToggleSiblings?: boolean;
  parentsHidden?: boolean;
  siblingsHidden?: boolean;
  /** Côté extérieur du couple de cette personne (voir `VisibilityToggleButton`) —
   * absent si elle n'a pas de conjoint affiché. */
  siblingToggleSide?: "left" | "right";
  onToggleVisibility?: (personId: string, direction: VisibilityDirection) => void;
  /** Vrai si les deux boîtes « Ajouter le père »/« Ajouter la mère » sont
   * ouvertes pour cette personne (voir `onToggleAddParents`) — seulement
   * pertinent quand ni `hasParents` ni `boundary.hasMoreAncestors` ne sont
   * vrais (aucun parent connu ni restant à charger). */
  addParentsOpen?: boolean;
  /** Bascule l'affichage des boîtes d'ajout de parent pour une personne sans
   * aucun parent connu (ni chargé, ni restant à charger) — dernier cran du
   * bouton unique « Afficher les parents » (voir `PersonBlock`). */
  onToggleAddParents?: (personId: string) => void;
  /** Ouvre le popup détail (voir `PersonPopup`) directement en mode d'ajout
   * du père ou de la mère — déclenché par une boîte d'ajout de parent. */
  onAddParent?: (personId: string, role: "father" | "mother") => void;
  /** Ouvre le popup détail (voir `PersonPopup`) au lieu de naviguer
   * directement vers la fiche complète. Sans ce contrôleur (composant
   * utilisé de façon purement statique), le clic navigue comme avant. */
  onOpenPopup?: (personId: string) => void;
  /** Vrai pour la personne centrale de l'arbre (voir `GenealogyTreeControls.centerId`) —
   * discriminant visuel sur la fiche, pour comprendre d'où part le
   * chargement borné n-2/n+2 initial. */
  isCenter?: boolean;
  /** v3 : vrai si cette personne fait partie de la lignée de sang du pivot
   * (`GenealogyTreeControls.bloodlineIds`) — la bascule parents+fratrie ne
   * s'affiche jamais pour un conjoint, voir
   * docs/ancestry-tree-rendering-rules.md, section 1. */
  canToggleParents?: boolean;
  /** v3 : change le pivot de l'arbre sur cette personne ("Afficher son arbre
   * généalogique"). */
  onSwitchPivot?: (personId: string) => void;
} & Record<string, unknown>;
type GenealogyFlowNode = Node<GenealogyFlowData, "person">;

/**
 * Bouton d'extension des descendants (données absentes, requête réseau) —
 * reprend l'icône double cercle Mars/Venus du bouton « Afficher son arbre
 * généalogique » (`onSwitchPivot`, voir plus bas) plutôt qu'un simple « + » :
 * même symbolique (ramification vers père/mère), centrée sous la carte, les
 * deux cercles empilés en dessous du point de jonction — demande
 * utilisateur. Le bouton équivalent pour les ascendants a été retiré :
 * l'unique bouton « Afficher les parents » (`VisibilityToggleButton`,
 * direction "parents", voir `PersonBlock`) couvre désormais aussi bien les
 * parents déjà chargés (bascule) que les ascendants restants à charger
 * (déclenche `onExpand(personId, "ancestors")`) que l'absence confirmée de
 * parent (ouvre les boîtes d'ajout).
 */
function ExpandButton({
  expanding,
  onClick,
}: {
  expanding: boolean;
  onClick: () => void;
}) {
  const label = messages.trees.genealogyExpandDescendants;
  return (
    <div className="genealogy-expand-down-wrap">
      <svg
        className="genealogy-expand-down-lines"
        viewBox="0 0 20 40"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M10 0 L10 12 L10 24" fill="none" stroke="currentColor" strokeWidth="1.3" />
      </svg>
      <button
        type="button"
        className={`genealogy-expand-down-btn${expanding ? " genealogy-expand-down-btn-loading" : ""}`}
        aria-label={label}
        title={label}
        disabled={expanding}
        data-testid="genealogy-expand-descendants"
        onClick={(event) => {
          // Empêche le clic de se propager au nœud React Flow (déplacement,
          // sélection) : seule l'extension doit se déclencher.
          event.stopPropagation();
          onClick();
        }}
      >
        <span className="genealogy-switch-pivot-circle genealogy-switch-pivot-circle-father" aria-hidden="true">
          <Mars aria-hidden="true" />
        </span>
        <span className="genealogy-switch-pivot-circle genealogy-switch-pivot-circle-mother" aria-hidden="true">
          <Venus aria-hidden="true" />
        </span>
      </button>
    </div>
  );
}

/**
 * Bouton de bascule de conjoint : avec un seul conjoint alternatif, bascule
 * directement dessus au clic (comportement historique). Avec **plusieurs**
 * conjoints alternatifs, un simple clic-clic (bascule vers le premier, puis
 * il faudrait recliquer pour atteindre les suivants) ne permet pas de
 * choisir directement lequel afficher — le clic ouvre alors un menu
 * déroulant listant chacun par son nom, plutôt que de les parcourir un par
 * un.
 */
function SwitchSpouseButton({
  alternatives,
  onSelect,
}: {
  alternatives: SpouseAlternative[];
  onSelect: (spouseId: string) => void;
}) {
  const label = messages.trees.genealogySwitchSpouse;
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const hasMenu = alternatives.length > 1;
  const menuTitleId = useId();

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as globalThis.Node)) setOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div className="genealogy-switch-spouse-wrap" ref={containerRef}>
      <button
        type="button"
        className="genealogy-switch-spouse-btn"
        aria-label={label}
        title={label}
        aria-haspopup={hasMenu ? "menu" : undefined}
        aria-expanded={hasMenu ? open : undefined}
        data-testid="genealogy-switch-spouse"
        onClick={(event) => {
          event.stopPropagation();
          if (hasMenu) {
            setOpen((prev) => !prev);
          } else if (alternatives[0]) {
            onSelect(alternatives[0].id);
          }
        }}
      >
        ⇄
      </button>
      {open && hasMenu && (
        <ul
          className="genealogy-switch-spouse-menu"
          role="menu"
          aria-labelledby={menuTitleId}
          data-testid="genealogy-switch-spouse-menu"
        >
          <li id={menuTitleId} role="presentation" className="genealogy-switch-spouse-menu-title">
            {messages.trees.genealogySwitchSpouseMenuTitle}
          </li>
          {alternatives.map((alt) => (
            <li key={alt.id} role="none">
              <button
                type="button"
                role="menuitem"
                className="genealogy-switch-spouse-menu-item"
                onClick={(event) => {
                  event.stopPropagation();
                  setOpen(false);
                  onSelect(alt.id);
                }}
              >
                {alt.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const VISIBILITY_LABELS: Record<VisibilityDirection, { show: string; hide: string }> = {
  parents: {
    show: messages.trees.genealogyShowParents,
    hide: messages.trees.genealogyHideParents,
  },
  siblings: {
    show: messages.trees.genealogyShowSiblings,
    hide: messages.trees.genealogyHideSiblings,
  },
};

/**
 * Icône de chevron pointant dans le sens de l'action : pour "parents", vers
 * le haut pour afficher (les parents apparaissent au-dessus), vers le bas
 * pour masquer (replie dans la fiche). Pour "siblings", vers l'EXTÉRIEUR du
 * couple pour afficher (la fratrie apparaît de ce côté), vers l'INTÉRIEUR
 * pour masquer (replie vers la fiche) — le sens dépend donc de `side`.
 *
 * Renvoie une clé (pas le composant lui-même) : passer un composant choisi
 * dynamiquement comme balise JSX (`<Icon/>`) est repéré par le linter comme
 * une définition de composant pendant le rendu (`react-hooks/static-components`) —
 * l'appelant fait le choix via un JSX conditionnel sur des imports stables.
 */
function toggleIconKey(
  direction: VisibilityDirection,
  hidden: boolean,
  side?: "left" | "right",
): "up" | "down" | "left" | "right" {
  if (direction === "parents") return hidden ? "up" : "down";
  const outward = side === "left" ? "left" : "right";
  const inward = side === "left" ? "right" : "left";
  return hidden ? outward : inward;
}

/**
 * Bouton rond de bascule d'affichage (chevron) : cache/affiche des données
 * déjà chargées, sans requête réseau — distinct des boutons « + » qui
 * chargent des données absentes (voir `ExpandButton`).
 */
function VisibilityToggleButton({
  direction,
  hidden,
  side,
  onClick,
}: {
  direction: VisibilityDirection;
  hidden: boolean;
  /** Côté d'ancrage (utilisé pour "siblings" seulement) : place le bouton du
   * côté EXTÉRIEUR du couple, jamais du côté du conjoint — sans quoi, quand
   * la personne est le membre GAUCHE de son propre couple, le bouton (par
   * défaut à droite) atterrit exactement sur le lien d'union entre les deux
   * conjoints. */
  side?: "left" | "right";
  onClick: () => void;
}) {
  const label = hidden ? VISIBILITY_LABELS[direction].show : VISIBILITY_LABELS[direction].hide;
  const sideClass = side ? ` genealogy-toggle-${direction}-${side}` : "";
  const iconKey = toggleIconKey(direction, hidden, side);
  return (
    <button
      type="button"
      className={`genealogy-toggle-btn genealogy-toggle-${direction}${sideClass}`}
      aria-label={label}
      title={label}
      aria-pressed={!hidden}
      data-testid={`genealogy-toggle-${direction}`}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      {iconKey === "up" && <ChevronUp aria-hidden="true" size={13} />}
      {iconKey === "down" && <ChevronDown aria-hidden="true" size={13} />}
      {iconKey === "left" && <ChevronLeft aria-hidden="true" size={13} />}
      {iconKey === "right" && <ChevronRight aria-hidden="true" size={13} />}
    </button>
  );
}

function PersonBlock({
  person,
  boundary,
  expanding = false,
  onExpand,
  spouseAlternatives,
  onSwitchSpouse,
  hasParents = false,
  parentsToggleHasEffect = true,
  knownParents = false,
  // v3 : bouton fratrie indépendant retiré (voir plus bas) — `canToggleSiblings`/
  // `siblingsHidden`/`siblingToggleSide` restent dans le type ci-dessous
  // pour ne pas modifier `GenealogyFlowData`, mais ne sont plus liées à une
  // variable locale ici (jamais lues).
  parentsHidden = false,
  onToggleVisibility,
  addParentsOpen = false,
  onToggleAddParents,
  onAddParent,
  onOpenPopup,
  isCenter = false,
  canToggleParents = true,
  onSwitchPivot,
}: {
  person: GenealogyPerson;
  boundary?: BoundaryFlags;
  expanding?: boolean;
  onExpand?: (personId: string, direction: ExpandDirection) => void;
  spouseAlternatives?: SpouseAlternative[];
  onSwitchSpouse?: (personId: string, spouseId: string) => void;
  hasParents?: boolean;
  parentsToggleHasEffect?: boolean;
  knownParents?: boolean;
  canToggleSiblings?: boolean;
  parentsHidden?: boolean;
  siblingsHidden?: boolean;
  siblingToggleSide?: "left" | "right";
  onToggleVisibility?: (personId: string, direction: VisibilityDirection) => void;
  addParentsOpen?: boolean;
  onToggleAddParents?: (personId: string) => void;
  onAddParent?: (personId: string, role: "father" | "mother") => void;
  onOpenPopup?: (personId: string) => void;
  isCenter?: boolean;
  /** v3 : voir `GenealogyFlowData.canToggleParents`. */
  canToggleParents?: boolean;
  /** v3 : voir `GenealogyFlowData.onSwitchPivot`. */
  onSwitchPivot?: (personId: string) => void;
}) {
  const Icon =
    person.gender === "MALE"
      ? Mars
      : person.gender === "FEMALE"
        ? Venus
        : User;
  const sexClass =
    person.gender === "MALE"
      ? "genealogy-person-male"
      : person.gender === "FEMALE"
        ? "genealogy-person-female"
        : "";
  const years =
    person.birthYear !== undefined || person.deathYear !== undefined
      ? [
          person.birthYear !== undefined ? String(person.birthYear) : "?",
          person.deathYear !== undefined ? String(person.deathYear) : "?",
        ].join(" – ")
      : null;
  const given = person.givenNames?.join(" ") ?? "";
  const surname = person.surnameParts?.join(" ") ?? "";
  // Ni parents déjà chargés ni ascendants restant à charger : le seul moyen
  // d'obtenir des parents pour cette personne est d'en ajouter un — les deux
  // boîtes d'ajout (voir plus bas) remplacent alors ce qu'aurait montré le
  // bouton « + » d'extension (retiré, fusionné dans le bouton unique
  // ci-dessous). On se base sur `knownParents` (et non `hasParents`, qui
  // exclut les enfants-feuilles sans famille propre) : un enfant-feuille a
  // ses parents déjà affichés au-dessus de lui dans la fratrie, il ne faut
  // donc jamais lui proposer d'en ajouter.
  const noKnownParents = !knownParents && !boundary?.hasMoreAncestors;
  // v3 : `hasParents` seul ne suffit pas — voir `parentsToggleHasEffect`
  // (le lien ascendant de cette personne peut être « éclipsé » par celui
  // d'un frère/sœur qui l'a atteint en premier ; basculer le sien alors
  // n'aurait aucun effet tant que le porteur actuel reste inchangé).
  const parentsToggleEligible = hasParents && parentsToggleHasEffect;
  return (
    <div className="genealogy-person-cell">
      {noKnownParents && addParentsOpen && onAddParent && (
        <>
          <div className="genealogy-add-parents-row" data-testid="genealogy-add-parents">
            <button
              type="button"
              className="genealogy-add-parent-box genealogy-add-parent-father"
              data-testid="genealogy-add-parent-father"
              onClick={(event) => {
                event.stopPropagation();
                onAddParent(person.id, "father");
              }}
            >
              <span className="genealogy-add-parent-icon" aria-hidden="true">
                <Plus size={18} />
              </span>
              <span className="genealogy-add-parent-label">{messages.trees.genealogyAddFather}</span>
            </button>
            <button
              type="button"
              className="genealogy-add-parent-box genealogy-add-parent-mother"
              data-testid="genealogy-add-parent-mother"
              onClick={(event) => {
                event.stopPropagation();
                onAddParent(person.id, "mother");
              }}
            >
              <span className="genealogy-add-parent-icon" aria-hidden="true">
                <Plus size={18} />
              </span>
              <span className="genealogy-add-parent-label">{messages.trees.genealogyAddMother}</span>
            </button>
          </div>
          {/* Tronc reliant les deux boîtes d'ajout au bouton de bascule
              (voir `.genealogy-add-parents-trunk`) : même esprit que le
              tronc partagé parent → enfant (`FamilyChildEdge`), en CSS pur
              ici (deux boîtes fixes côte à côte, pas besoin du calcul de
              mise en page React Flow). Coins arrondis (rayon `TRUNK_CORNER_RADIUS`,
              comme `roundedTrunkPath`) et même épaisseur/couleur que
              `.genealogy-child-edge`, pour un rendu identique à un vrai
              lien parent → enfant — demande utilisateur. Le viewBox est en
              correspondance 1:1 avec la taille réelle (`.genealogy-add-parents-trunk`)
              plutôt qu'étiré (`preserveAspectRatio="none"` sur des
              proportions différentes), afin que les arcs restent des
              quarts de cercle et non des ellipses. */}
          <svg
            className="genealogy-add-parents-trunk"
            viewBox="0 0 212 104"
            aria-hidden="true"
          >
            <path
              d="M50 0 L50 52 Q50 64 62 64 L150 64 Q162 64 162 52 L162 0 M106 64 L106 104"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
          </svg>
        </>
      )}
      <div className="genealogy-top-controls">
        {/* v3 : une seule bascule parents+fratrie (jamais sur un conjoint,
            voir `canToggleParents` / `bloodlineIds`) — remplace les deux
            boutons indépendants du moteur existant
            ("parents" ci-dessous, "siblings" retiré). */}
        {canToggleParents &&
          onToggleVisibility &&
          (parentsToggleEligible || boundary?.hasMoreAncestors || noKnownParents) && (
            <VisibilityToggleButton
              direction="parents"
              hidden={parentsToggleEligible ? parentsHidden : !addParentsOpen}
              onClick={() => {
                if (parentsToggleEligible) {
                  onToggleVisibility(person.id, "parents");
                } else if (boundary?.hasMoreAncestors && onExpand) {
                  onExpand(person.id, "ancestors");
                } else if (onToggleAddParents) {
                  onToggleAddParents(person.id);
                }
              }}
            />
          )}
      </div>
      {spouseAlternatives && spouseAlternatives.length > 0 && onSwitchSpouse && (
        <SwitchSpouseButton
          alternatives={spouseAlternatives}
          onSelect={(spouseId) => onSwitchSpouse(person.id, spouseId)}
        />
      )}
      {onSwitchPivot && (
        <div className="genealogy-switch-pivot-wrap">
          {/* Double cercle façon Ancestry (voir
              docs/ancestry-tree-rendering-rules.md, section 2, "Icône en
              haut à gauche d'une tuile") : père (bleu/Mars) au-dessus,
              mère (rose/Venus) en dessous, en dehors du cadre de la
              carte — deux traits le relient au coin de la carte pour
              évoquer une petite ramification, plutôt que de coller
              l'icône dans un coin de la carte elle-même. */}
          <svg
            className="genealogy-switch-pivot-lines"
            viewBox="0 0 20 40"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d="M9 8 L20 20 L9 32" fill="none" stroke="currentColor" strokeWidth="1.3" />
          </svg>
          <button
            type="button"
            className="genealogy-switch-pivot-btn"
            title={messages.genealogyV3.showTreeOf}
            aria-label={messages.genealogyV3.showTreeOf}
            data-testid="genealogy-switch-pivot"
            onClick={(event) => {
              event.stopPropagation();
              onSwitchPivot(person.id);
            }}
          >
            <span className="genealogy-switch-pivot-circle genealogy-switch-pivot-circle-father" aria-hidden="true">
              <Mars aria-hidden="true" />
            </span>
            <span className="genealogy-switch-pivot-circle genealogy-switch-pivot-circle-mother" aria-hidden="true">
              <Venus aria-hidden="true" />
            </span>
          </button>
        </div>
      )}
      <Link
        href={`/people/${person.slug}`}
        className={`genealogy-person-box${isCenter ? " genealogy-person-box-center" : ""}`}
        onClick={(event) => {
          if (onOpenPopup) {
            event.preventDefault();
            onOpenPopup(person.id);
          }
        }}
      >
        {isCenter && (
          <span
            className="genealogy-person-center-badge"
            title={messages.trees.genealogyCenterBadge}
            aria-hidden="true"
            data-testid="genealogy-person-center-badge"
          >
            <Star aria-hidden="true" size={11} fill="currentColor" />
          </span>
        )}
        <Handle
          type="target"
          position={Position.Top}
          id="top"
          style={{ background: "transparent", border: "none", width: 0, height: 0 }}
        />
        <Handle
          type="source"
          position={Position.Bottom}
          id="bottom"
          style={{ background: "transparent", border: "none", width: 0, height: 0 }}
        />
        {/* Décalées vers le bas (73 % de la hauteur de la carte, soit le
            centre de la zone de texte) plutôt qu'au milieu de la carte
            entière : sinon le trait conjoint passe au niveau de l'icône,
            au-dessus du nom — demande utilisateur. */}
        <Handle
          type="source"
          position={Position.Right}
          id="right"
          style={{
            background: "transparent",
            border: "none",
            width: 0,
            height: 0,
            top: "73%",
            transform: "translate(50%, -50%)",
          }}
        />
        <Handle
          type="target"
          position={Position.Left}
          id="left"
          style={{
            background: "transparent",
            border: "none",
            width: 0,
            height: 0,
            top: "73%",
            transform: "translate(-50%, -50%)",
          }}
        />
        <span className={`genealogy-person-head${sexClass ? ` ${sexClass}` : ""}`}>
          <Icon aria-hidden="true" />
        </span>
        <span className="genealogy-person-text">
          <span className="genealogy-person-name" title={given || person.displayForm}>
            {given || person.displayForm}
          </span>
          {surname && (
            <span className="genealogy-person-surname" title={surname}>
              {surname}
            </span>
          )}
          {years && <span className="genealogy-person-years">{years}</span>}
        </span>
      </Link>
      {boundary?.hasMoreDescendants && onExpand && (
        <ExpandButton
          expanding={expanding}
          onClick={() => onExpand(person.id, "descendants")}
        />
      )}
    </div>
  );
}

function GenealogyPersonNode({ data }: NodeProps<GenealogyFlowNode>) {
  return (
    <PersonBlock
      person={data.person}
      boundary={data.boundary}
      expanding={data.expanding}
      onExpand={data.onExpand}
      spouseAlternatives={data.spouseAlternatives}
      onSwitchSpouse={data.onSwitchSpouse}
      hasParents={data.hasParents}
      parentsToggleHasEffect={data.parentsToggleHasEffect}
      knownParents={data.knownParents}
      canToggleSiblings={data.canToggleSiblings}
      parentsHidden={data.parentsHidden}
      siblingsHidden={data.siblingsHidden}
      siblingToggleSide={data.siblingToggleSide}
      onToggleVisibility={data.onToggleVisibility}
      addParentsOpen={data.addParentsOpen}
      onToggleAddParents={data.onToggleAddParents}
      onAddParent={data.onAddParent}
      onOpenPopup={data.onOpenPopup}
      isCenter={data.isCenter}
      canToggleParents={data.canToggleParents}
      onSwitchPivot={data.onSwitchPivot}
    />
  );
}

const nodeTypes = { person: GenealogyPersonNode } satisfies NodeTypes;

type ChildEdgeData = {
  trunk?: { x: number; bottomY: number; busY: number; touchesUnionLine: boolean };
} & Record<string, unknown>;
type ChildFlowEdge = Edge<ChildEdgeData, "child">;

/** Rayon (px) des coins arrondis du tronc partagé (voir `roundedTrunkPath`). */
const TRUNK_CORNER_RADIUS = 12;

/**
 * Construit le chemin du tronc partagé avec des coins arrondis plutôt que
 * des angles droits (demande utilisateur) : deux segments verticaux reliés
 * par un palier horizontal (`busY`), chaque virage remplacé par un arc de
 * cercle (`Q`, quadratique — le point de contrôle au coin exact produit un
 * arc tangent aux deux segments). Le rayon est réduit (`Math.min`) si l'un
 * des trois segments est trop court pour l'accueillir, afin que l'arc ne
 * déborde jamais au-delà de l'extrémité du tronc ou du palier.
 */
function roundedTrunkPath(
  x: number,
  bottomY: number,
  busY: number,
  targetX: number,
  targetY: number,
  radius: number = TRUNK_CORNER_RADIUS,
): string {
  const horizontalDist = Math.abs(targetX - x);
  // Pas de décalage horizontal (enfant directement sous le tronc) : un seul
  // trait vertical, rien à arrondir.
  if (horizontalDist < 1) {
    return `M ${x} ${bottomY} L ${x} ${busY} L ${targetX} ${targetY}`;
  }
  const verticalDist1 = Math.abs(busY - bottomY);
  const verticalDist2 = Math.abs(targetY - busY);
  const r = Math.max(0, Math.min(radius, horizontalDist / 2, verticalDist1, verticalDist2));
  const busDir = busY >= bottomY ? 1 : -1;
  const targetDir = targetX >= x ? 1 : -1;
  const dropDir = targetY >= busY ? 1 : -1;
  return [
    `M ${x} ${bottomY}`,
    `L ${x} ${busY - busDir * r}`,
    `Q ${x} ${busY} ${x + targetDir * r} ${busY}`,
    `L ${targetX - targetDir * r} ${busY}`,
    `Q ${targetX} ${busY} ${targetX} ${busY + dropDir * r}`,
    `L ${targetX} ${targetY}`,
  ].join(" ");
}

/**
 * Arête parent(s) → enfant en « tronc partagé » (façon organigramme) : un
 * seul trait descend du centre du couple jusqu'à un palier horizontal
 * commun, d'où repart une chute vers l'enfant. Tous les enfants d'une même
 * famille partagent le même tronc, qui se superpose visuellement en une
 * seule ligne au lieu d'un trait par adulte.
 */
/** Rayon (px) du rond marquant la jonction entre le tronc partagé et le lien
 * d'union (voir `ChildEdgeData.trunk.touchesUnionLine`). */
const UNION_JUNCTION_DOT_RADIUS = 4;

function FamilyChildEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
  markerEnd,
  style,
}: EdgeProps<ChildFlowEdge>) {
  const trunk = data?.trunk;
  const x = trunk?.x ?? sourceX;
  const bottomY = trunk?.bottomY ?? sourceY;
  const busY = trunk?.busY ?? (bottomY + targetY) / 2;
  const path = roundedTrunkPath(x, bottomY, busY, targetX, targetY);
  return (
    <>
      <BaseEdge path={path} markerEnd={markerEnd} style={style} />
      {/* Marque la jonction où ce tronc partagé se détache du lien d'union
          (demande utilisateur) — uniquement quand `bottomY` tombe réellement
          sur ce lien (`touchesUnionLine`, voir `unionAnchorBottomY`), jamais
          quand le tronc part du bas d'une carte (parent seul, ou enfant
          scindé sur un seul parent réel), où il n'y a pas de lien d'union à
          rejoindre à cet endroit précis. */}
      {trunk?.touchesUnionLine && (
        <circle
          className="genealogy-union-junction-dot"
          cx={x}
          cy={bottomY}
          r={UNION_JUNCTION_DOT_RADIUS}
        />
      )}
    </>
  );
}

type UnionEdgeData = {
  sourceGender?: string;
  targetGender?: string;
} & Record<string, unknown>;
type UnionFlowEdge = Edge<UnionEdgeData, "union">;

/** Couleur du trait selon le genre — mêmes teintes que l'icône de tête de
 * chaque carte (`.genealogy-person-male`/`-female`), grise sinon. */
function genderLineColor(gender: string | undefined): string {
  if (gender === "MALE") return "#4f8ef7";
  if (gender === "FEMALE") return "#f685b4";
  return "var(--ink-muted)";
}

/**
 * Arête d'union (couple) : ligne droite coupée en deux couleurs — moitié
 * gauche selon le genre du conjoint de gauche, moitié droite selon celui de
 * droite (demande utilisateur) — via un dégradé à arrêt net (deux stops au
 * même point à 50 %, pas de fondu) plutôt qu'une couleur unique.
 */
function FamilyUnionEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
  markerEnd,
  style,
}: EdgeProps<UnionFlowEdge>) {
  const gradientId = `genealogy-union-gradient-${id}`;
  const leftColor = genderLineColor(data?.sourceGender);
  const rightColor = genderLineColor(data?.targetGender);
  const path = `M ${sourceX} ${sourceY} L ${targetX} ${targetY}`;
  return (
    <>
      <defs>
        <linearGradient
          id={gradientId}
          x1={sourceX}
          y1={sourceY}
          x2={targetX}
          y2={targetY}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="50%" style={{ stopColor: leftColor }} />
          <stop offset="50%" style={{ stopColor: rightColor }} />
        </linearGradient>
      </defs>
      <BaseEdge path={path} markerEnd={markerEnd} style={{ ...style, stroke: `url(#${gradientId})` }} />
    </>
  );
}

const edgeTypes = { child: FamilyChildEdge, union: FamilyUnionEdge } satisfies EdgeTypes;

export type GenealogyTreeControls = {
  boundary?: Record<string, BoundaryFlags>;
  expandingIds?: Set<string>;
  onExpand?: (personId: string, direction: ExpandDirection) => void;
  spouseAlternatives?: Record<string, string[]>;
  /** Nécessaire pour afficher le nom de chaque conjoint alternatif dans le
   * menu déroulant (voir `SwitchSpouseButton`) : un conjoint non actif peut
   * ne pas apparaître comme nœud de l'arbre affiché (son union est
   * suspendue tant qu'elle n'est pas choisie), donc son nom n'est pas
   * forcément disponible via les nœuds du layout — cette table couvre
   * toutes les personnes chargées, affichées ou non. */
  personById?: ReadonlyMap<string, GenealogyPerson>;
  onSwitchSpouse?: (personId: string, spouseId: string) => void;
  /** Personnes ayant au moins un parent connu ET ayant fondé leur propre
   * famille (bouton de bascule éligible). */
  hasParents?: ReadonlySet<string>;
  /** v3 : sous-ensemble de `hasParents` pour qui la bascule a un effet réel
   * sur ce qui est actuellement affiché — voir
   * `GenealogyForest.parentsToggleHasEffect`. */
  parentsToggleHasEffect?: ReadonlySet<string>;
  /** Personnes ayant au moins un parent connu, fondé leur propre famille ou
   * non (sur-ensemble de `hasParents`) — voir `GenealogyForest.knownParents`. */
  knownParents?: ReadonlySet<string>;
  /** Groupe de fratrie complet par personne (voir `GenealogyForest.siblingGroups`) —
   * le bouton de bascule fratrie n'est proposé que sur le premier du groupe. */
  siblingGroups?: Record<string, string[]>;
  hiddenParentsFor?: ReadonlySet<string>;
  hiddenSiblingsFor?: ReadonlySet<string>;
  onToggleVisibility?: (personId: string, direction: VisibilityDirection) => void;
  /** Personnes pour qui les boîtes d'ajout de parent sont ouvertes (voir
   * `PersonBlock.addParentsOpen`). */
  addParentsFor?: ReadonlySet<string>;
  /** Voir `PersonBlock.onToggleAddParents`. */
  onToggleAddParents?: (personId: string) => void;
  /** Voir `PersonBlock.onAddParent`. */
  onAddParent?: (personId: string, role: "father" | "mother") => void;
  /** Voir `PersonBlock.onOpenPopup`. */
  onOpenPopup?: (personId: string) => void;
  /** Personne centrale de l'arbre (voir `PersonBlock.isCenter`) — la
   * personne autour de laquelle le voisinage n-2/n+2 initial a été calculé,
   * pas la dernière personne étendue (`GenealogyTreeLoader` la fige à sa
   * valeur de départ, `initial.centerId`). */
  centerId?: string;
  /** Demande de recentrage de la vue (pan) sur une personne — déclenchée par
   * `GenealogyTreeLoader` après une action qui fait bouger l'arbre (afficher
   * les enfants/parents d'un bloc, ce qui ajoute ou révèle des nœuds et
   * redistribue toute la mise en page) : sans ce recentrage, la personne sur
   * laquelle l'utilisateur vient de cliquer peut se retrouver hors champ,
   * l'arbre semblant « sauter » ailleurs (demande utilisateur). `token`
   * change à chaque demande, y compris pour la même personne deux fois de
   * suite (ex. remontrer les parents juste après les avoir cachés) — sans
   * lui, un second recentrage sur le même id ne redéclencherait pas l'effet
   * (React ne re-render pas sur une valeur de prop identique). */
  focusRequest?: { personId: string; token: number };
  /** v3 : ascendants/descendants/fratrie par le sang du pivot courant (voir
   * `GenealogyTreeLoader.bloodlineIds`) — la bascule parents+fratrie ne
   * s'affiche que pour ces personnes, jamais pour un conjoint. */
  bloodlineIds?: ReadonlySet<string>;
  /** v3 : change le pivot de l'arbre ("Afficher son arbre généalogique",
   * bouton par carte). */
  onSwitchPivot?: (personId: string) => void;
  /** v3 : vrai pendant le chargement d'un changement de pivot. */
  pivotLoading?: boolean;
  /** v3 : fil d'Ariane des pivots visités (le dernier = pivot courant). */
  breadcrumb?: { id: string; label: string }[];
  /** v3 : revient à un pivot déjà visité (clic sur une entrée du fil
   * d'Ariane). */
  onBreadcrumbClick?: (personId: string) => void;
};

/**
 * Traduit un layout déjà calculé (voir `layoutGenealogy`, appelé séparément
 * et mémoïsé par `GenealogyTree` — coûteux, récursif sur toute la forêt) en
 * nœuds/arêtes utilisables par React Flow. Volontairement séparé du calcul
 * de layout lui-même : cette étape ne dépend que des positions déjà
 * calculées et des `controls` (état d'interaction — boutons, survol,
 * personne centrale…), un simple mapping O(n) bon marché à refaire à chaque
 * rendu, contrairement au calcul de mise en page qui ne doit tourner que
 * lorsque la forêt ou `addParentsFor` changent réellement.
 */
function toFlowGraph(
  layout: ReturnType<typeof layoutGenealogy>,
  controls: GenealogyTreeControls = {},
) {
  // Côté extérieur du couple pour chaque personne mariée (voir
  // `VisibilityToggleButton`) : à partir des arêtes d'union et des positions
  // réelles des deux conjoints, le membre le plus à gauche a son extérieur à
  // gauche (son conjoint est à droite), et inversement — pour que le bouton
  // de bascule fratrie (affiché sur la personne, pas sur son conjoint) ne se
  // retrouve jamais sur le lien d'union entre les deux.
  const nodeById = new Map(layout.nodes.map((node) => [node.id, node]));
  const unionSide = new Map<string, "left" | "right">();
  for (const edge of layout.edges) {
    if (edge.kind !== "union") continue;
    const sourceNode = nodeById.get(edge.source);
    const targetNode = nodeById.get(edge.target);
    if (!sourceNode || !targetNode) continue;
    if (sourceNode.x <= targetNode.x) {
      unionSide.set(sourceNode.id, "left");
      unionSide.set(targetNode.id, "right");
    } else {
      unionSide.set(sourceNode.id, "right");
      unionSide.set(targetNode.id, "left");
    }
  }

  const nameOf = (personId: string): string =>
    nodeById.get(personId)?.person.displayForm ??
    controls.personById?.get(personId)?.displayForm ??
    personId;

  const nodes: GenealogyFlowNode[] = layout.nodes.map((node) => {
    return {
      id: node.id,
      type: "person",
      position: { x: node.x, y: node.y },
      data: {
        person: node.person,
        boundary: controls.boundary?.[node.id],
        expanding: controls.expandingIds?.has(node.id) ?? false,
        onExpand: controls.onExpand,
        spouseAlternatives: controls.spouseAlternatives?.[node.id]?.map((id) => ({
          id,
          name: nameOf(id),
        })),
        onSwitchSpouse: controls.onSwitchSpouse,
        hasParents: controls.hasParents?.has(node.id) ?? false,
        parentsToggleHasEffect: controls.parentsToggleHasEffect
          ? controls.parentsToggleHasEffect.has(node.id)
          : true,
        knownParents: controls.knownParents?.has(node.id) ?? false,
        // v3 : bouton fratrie indépendant retiré (fusionné dans la bascule
        // parents unique, voir `canToggleParents` ci-dessous) — toujours
        // `false` ici plutôt que supprimé, pour rester au plus près du
        // moteur existant.
        canToggleSiblings: false,
        parentsHidden: controls.hiddenParentsFor?.has(node.id) ?? false,
        siblingsHidden: controls.hiddenSiblingsFor?.has(node.id) ?? false,
        siblingToggleSide: unionSide.get(node.id),
        onToggleVisibility: controls.onToggleVisibility,
        addParentsOpen: controls.addParentsFor?.has(node.id) ?? false,
        onToggleAddParents: controls.onToggleAddParents,
        onAddParent: controls.onAddParent,
        onOpenPopup: controls.onOpenPopup,
        isCenter: controls.centerId !== undefined && node.id === controls.centerId,
        // v3 : jamais sur un conjoint — voir docs/ancestry-tree-rendering-rules.md,
        // section 1. Sans `bloodlineIds` fourni (rétro-compatibilité), la
        // bascule reste disponible pour tout le monde comme avant.
        canToggleParents: controls.bloodlineIds ? controls.bloodlineIds.has(node.id) : true,
        // v3 : jamais sur le pivot courant (son arbre est par définition déjà
        // affiché) NI sur un ascendant par le sang du pivot — celui-ci a déjà
        // son propre bouton parents/fratrie pour déplier ses ascendants sur
        // place, ce raccourci serait redondant. Seul un conjoint (hors
        // lignée de sang) n'a aucun autre moyen d'explorer ses propres
        // ascendants : voir docs/ancestry-tree-rendering-rules.md, section 1
        // (cas Elizabeth of York). Sans `bloodlineIds` fourni (rétro-
        // compatibilité), le bouton reste disponible pour tout le monde
        // hormis le pivot, comme avant.
        onSwitchPivot:
          controls.onSwitchPivot &&
          node.id !== controls.centerId &&
          (controls.bloodlineIds ? !controls.bloodlineIds.has(node.id) : true)
            ? controls.onSwitchPivot
            : undefined,
      },
      // Taille déclarée explicitement (toujours fixe, voir `PersonBlock`) au
      // lieu de compter sur la mesure automatique du DOM après montage :
      // sans elle, `node.measured` reste indéfini pour des consommateurs qui
      // lisent la taille directement sur le nœud plutôt que sur le rendu HTML
      // (ex. `<MiniMap>`, qui n'affichait alors aucun rectangle — voir
      // `nodeHasDimensions` dans `@xyflow/system`).
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
      draggable: true,
    };
  });

  const edges: Edge[] = layout.edges.map((edge) =>
    flowEdge(edge, nodeById),
  );

  return { nodes, edges };
}

/** Fabrique une arête React Flow selon le type (union / parent-enfant). */
function flowEdge(
  edge: GenealogyLayoutEdge,
  nodeById: Map<string, GenealogyLayoutNode>,
): Edge {
  if (edge.kind === "union") {
    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: "union",
      className: "genealogy-union-edge",
      sourceHandle: "right",
      targetHandle: "left",
      data: {
        sourceGender: nodeById.get(edge.source)?.person.gender,
        targetGender: nodeById.get(edge.target)?.person.gender,
      },
    };
  }
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    type: "child",
    className: "genealogy-child-edge",
    sourceHandle: "bottom",
    targetHandle: "top",
    data: { trunk: edge.trunk },
  };
}

/**
 * Recentre la vue (pan, zoom inchangé) sur `focusRequest.personId` à chaque
 * nouvelle demande (`token`) — enfant de `<ReactFlow>` pour avoir accès au
 * contexte via `useReactFlow` (voir `GenealogyTreeControls.focusRequest`).
 * Ne rend rien : effet de bord pur, déclenché après le recalcul de la mise
 * en page (les `nodes` passés reflètent déjà les blocs nouvellement
 * affichés/révélés par l'action qui a émis cette demande).
 */
function FocusController({
  focusRequest,
  nodes,
}: {
  focusRequest?: { personId: string; token: number };
  nodes: GenealogyFlowNode[];
}) {
  const { setCenter, getZoom } = useReactFlow();
  useEffect(() => {
    if (!focusRequest) return;
    const node = nodes.find((n) => n.id === focusRequest.personId);
    if (!node) return;
    setCenter(node.position.x + NODE_WIDTH / 2, node.position.y + NODE_HEIGHT / 2, {
      zoom: getZoom(),
      duration: 400,
    });
    // Ne dépend que de `token` (pas de `nodes`/`getZoom`, qui changent à
    // chaque rendu) : une seule requête de centrage par demande, pas à
    // chaque nouveau calcul de mise en page qui suivrait (ex. déplacement
    // manuel d'un bloc par l'utilisateur).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest?.token]);
  return null;
}

// Représentation graphique (pan/zoom) de la forêt généalogique d'un arbre.
// Toutes les props de contrôle sont facultatives : sans elles, aucune icône
// d'extension ni de bascule n'est affichée (rendu statique, forêt déjà
// complète).
export function GenealogyTree({
  forest,
  ...controls
}: {
  forest: GenealogyFamily[];
} & GenealogyTreeControls) {
  // Calcul de layout mémoïsé : récursif sur toute la forêt (coûteux sur un
  // grand arbre, voir `layoutFamily`), il ne doit tourner que lorsque la
  // forêt ou `addParentsFor` changent réellement — pas à chaque rendu
  // déclenché par un état d'interaction sans rapport (ex. le spinner
  // `expandingIds` pendant une extension réseau), sans quoi une simple icône
  // de chargement recalculerait la position de toutes les personnes de
  // l'arbre. Placé AVANT le retour anticipé ci-dessous (règle des hooks :
  // toujours appelés, dans le même ordre, à chaque rendu).
  const layout = useMemo(
    () => layoutGenealogy(forest, controls.addParentsFor),
    [forest, controls.addParentsFor],
  );

  if (forest.length === 0) {
    return (
      <div className="empty-state" data-testid="empty-genealogy">
        <p>{messages.trees.genealogyEmpty}</p>
      </div>
    );
  }

  const { nodes, edges } = toFlowGraph(layout, controls);

  return (
    <div className="genealogy-flow" data-testid="genealogy-tree">
      {controls.breadcrumb && controls.breadcrumb.length > 1 && (
        <nav
          data-testid="genealogy-pivot-breadcrumb"
          style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8, fontSize: 13 }}
        >
          {controls.breadcrumb.map((entry, index) => {
            const isLast = index === controls.breadcrumb!.length - 1;
            return (
              <span key={entry.id} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                {index > 0 && <span aria-hidden="true">›</span>}
                {isLast || !controls.onBreadcrumbClick ? (
                  <strong>{entry.label}</strong>
                ) : (
                  <button
                    type="button"
                    onClick={() => controls.onBreadcrumbClick!(entry.id)}
                    style={{
                      border: "none",
                      background: "transparent",
                      padding: 0,
                      font: "inherit",
                      textDecoration: "underline",
                      cursor: "pointer",
                    }}
                  >
                    {entry.label}
                  </button>
                )}
              </span>
            );
          })}
        </nav>
      )}
      <ReactFlow
        // v3 : remonte entièrement React Flow à chaque changement de pivot
        // (`centerId`) — `fitView` (prop ci-dessous) ne s'applique qu'au
        // montage initial, jamais aux changements de `nodes` ultérieurs
        // (voir `FocusController`, qui ne fait que centrer sur UN nœud au
        // zoom courant — insuffisant après un changement de pivot, qui
        // remplace tout le graphe affiché et peut laisser la vue vide, hors
        // champ du nouvel arbre). Un remontage relance `fitView` proprement.
        key={controls.centerId ?? "no-center"}
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        nodesConnectable={false}
        elementsSelectable={false}
        zoomOnDoubleClick={false}
        deleteKeyCode={null}
      >
        <Controls position="bottom-right" />
        <MiniMap
          position="bottom-left"
          pannable
          zoomable
          nodeColor={(node) => genderLineColor((node as GenealogyFlowNode).data.person.gender)}
          nodeBorderRadius={4}
          className="genealogy-minimap"
        />
        <FocusController focusRequest={controls.focusRequest} nodes={nodes} />
      </ReactFlow>
    </div>
  );
}
