"use client";

// Panneau latéral gauche affiché au clic sur le bouton chevron de la toolbar
// (voir `GenealogyTreeLoader`) : résume la personne centrale de l'arbre
// actuellement affiché (nom, statut, naissance/décès, conjoint(e)s,
// enfants, événements). Design repris tel quel de la maquette de handoff
// `panneau-lateral-personne.html` (demande utilisateur) — classes
// `genealogy-person-panel__*` ci-dessous, structure calquée sur ce fichier,
// adaptée aux données réellement disponibles côté client (pas de profession :
// cette donnée n'est chargée nulle part ailleurs dans l'appli non plus).

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { ChevronDown, ChevronLeft, GitMerge, IdCard, Mars, Pencil, UserPlus, Venus, X } from "lucide-react";
import { messages } from "@/i18n/messages";
import { formatDateRange, rangeSortKey, type DateRange, type DateValue } from "@/lib/domain/dates/date";
import { RELATION_ROLES, RELATION_TYPES } from "@/lib/domain/relations/relation";
import { EVENT_TYPES } from "@/lib/domain/events/event";
import { EVENT_TYPE_LABELS } from "@/lib/domain/events/event-labels";
import type { GenealogyPerson, GenealogyRelation } from "@/lib/domain/genealogy-v3/tree-v3";
import type { AddMode } from "./PersonPopup";
import { MergePersonModal } from "@/features/persons/MergePersonModal";

/** Libellés des choix du menu « Ajouter » — mêmes clés i18n que
 * `PersonPopup.ADD_LABELS` (non exporté, structure recopiée ici plutôt que
 * partagée entre les deux composants — même convention que `hueFromId`). */
const ADD_RELATION_LABELS: Record<AddMode, string> = {
  spouse: messages.trees.genealogyAddSpouse,
  child: messages.trees.genealogyAddChild,
  father: messages.trees.genealogyAddFather,
  mother: messages.trees.genealogyAddMother,
  sibling: messages.trees.genealogyAddSibling,
};

type PersonDetail = {
  name: { givenNames: string[]; surnameParts: string[]; prefix?: string; suffix?: string };
  gender: string;
  birth?: { date?: DateRange; place?: string };
  death?: { date?: DateRange; place?: string };
  living: boolean;
  photoMediaId?: string;
};

/** Forme renvoyée par `GET /api/v1/events` (voir `serialize` dans cette
 * route) — seuls les champs utilisés par la timeline sont repris ici.
 * `relativePersonId` n'existe pas côté API : ajouté côté client aux
 * événements d'un proche (voir l'effet qui peuple `relativeEvents`), absent
 * des événements propres de la personne du panneau. */
type PersonEvent = {
  id: string;
  type: string;
  title?: string;
  date?: DateRange;
  place: { id: string; name: string } | null;
  participations: { role: string; person: { id: string; name: { displayForm: string } } }[];
  relativePersonId?: string;
};

/** Autres participants d'un événement (ex. le conjoint d'un mariage) —
 * demande utilisateur (« avec qui s'est-elle mariée ? »), même principe que
 * `PersonChronology.factLabel` : tout participant autre que `subjectId`, le
 * sujet de cette ligne (la personne du panneau pour un événement propre, le
 * proche concerné pour un événement affiché en mode « Tous les
 * événements » — voir `event.relativePersonId`). Id conservé (pas
 * seulement le nom) pour en faire un lien cliquable, voir `PersonNameLink`. */
function otherParticipants(event: PersonEvent, subjectId: string): { id: string; displayForm: string }[] {
  return event.participations
    .filter((p) => p.person.id !== subjectId)
    .map((p) => ({ id: p.person.id, displayForm: p.person.name.displayForm }));
}

/** Insère `node` à l'emplacement de « {name} » dans un message i18n — même
 * principe que `PersonChronology.withNameNode`. */
function withNameNode(template: string, node: ReactNode): ReactNode {
  const placeholder = "{name}";
  const index = template.indexOf(placeholder);
  if (index === -1) return template;
  return (
    <>
      {template.slice(0, index)}
      {node}
      {template.slice(index + placeholder.length)}
    </>
  );
}

/** Nom cliquable dans la timeline (voir « Événements ») : centre l'arbre sur
 * cette personne et bascule le panneau sur ses propres informations — même
 * comportement que `PersonChip` dans « Famille immédiate » (demande
 * utilisateur), pour un participant qui n'est pas forcément dans cette
 * liste (ex. l'ex-conjoint d'un proche). */
function PersonNameLink({
  id,
  name,
  onSelect,
}: {
  id: string;
  name: string;
  onSelect: (personId: string) => void;
}) {
  return (
    <button type="button" className="genealogy-person-panel__event-name-link" onClick={() => onSelect(id)}>
      {name}
    </button>
  );
}

function PersonNameLinks({
  persons,
  onSelect,
}: {
  persons: { id: string; displayForm: string }[];
  onSelect: (personId: string) => void;
}) {
  return (
    <>
      {persons.map((person, index) => (
        <span key={person.id}>
          {index > 0 && ", "}
          <PersonNameLink id={person.id} name={person.displayForm} onSelect={onSelect} />
        </span>
      ))}
    </>
  );
}

/** Libellé affiché en tête de ligne (voir `PersonChronology.factLabel`,
 * même règle : un événement personnalisé affiche son titre saisi plutôt que
 * le libellé générique de son type). */
function eventLabel(event: PersonEvent): string {
  if (event.type === EVENT_TYPES.CUSTOM_EVENT && event.title) return event.title;
  return EVENT_TYPE_LABELS[event.type] ?? event.type;
}

/** Vrai si `a` et `b` réunissent exactement les mêmes personnes (même union,
 * potentiellement racontée par deux faits distincts — mariage, divorce). */
function haveSameParticipants(a: PersonEvent, b: PersonEvent): boolean {
  const idsOf = (event: PersonEvent) =>
    [...new Set(event.participations.map((p) => p.person.id))].sort();
  const aIds = idsOf(a);
  const bIds = idsOf(b);
  return aIds.length > 0 && aIds.length === bIds.length && aIds.every((id, i) => id === bIds[i]);
}

const DEATH_TYPES = new Set<string>([EVENT_TYPES.DEATH, EVENT_TYPES.BURIAL]);

/** Vrai si l'événement est le décès/inhumation de la personne du panneau
 * elle-même — pas celui d'un proche (`relativePersonId` présent) affiché en
 * mode « Tous les événements », qui ne doit pas être traité comme LE décès
 * de référence pour le tri. */
function isOwnDeathEvent(event: PersonEvent): boolean {
  return DEATH_TYPES.has(event.type) && !event.relativePersonId;
}

/** Clé de tri du décès de la personne du panneau : la date de son propre
 * décès/inhumation connue, ou l'infini si elle n'a pas de date (ou que la
 * personne n'a pas d'événement de décès dans la liste). */
function deathSortKey(events: PersonEvent[]): number {
  return events
    .filter(isOwnDeathEvent)
    .reduce(
      (min, event) => Math.min(min, event.date ? rangeSortKey(event.date) : Number.MAX_SAFE_INTEGER),
      Number.MAX_SAFE_INTEGER,
    );
}

/** Départage deux événements datés du même jour (ex. naissance et baptême
 * enregistrés à la même date) : la naissance reste toujours avant tout
 * autre fait de la journée, et le décès/l'inhumation après — un simple
 * décalage bien plus petit que l'unité d'un jour dans `rangeSortKey`
 * (granularité ≥ 1), donc sans effet sur des dates différentes. */
function sameDayPriority(type: string): number {
  if (type === EVENT_TYPES.BIRTH) return -0.2;
  if (DEATH_TYPES.has(type)) return 0.2;
  return 0;
}

/** Clé de tri d'un événement : un événement sans date est placé juste avant
 * le décès de la personne du panneau (demande utilisateur) plutôt que
 * relégué en toute fin de liste, sauf s'il s'agit de son propre décès ou
 * inhumation sans date, qui reste en dernier — le décès/inhumation d'un
 * proche sans date suit la règle générale (avant le décès de la personne du
 * panneau), il n'est pas exempté. */
function eventSortKey(event: PersonEvent, deathKey: number): number {
  if (event.date) return rangeSortKey(event.date) + sameDayPriority(event.type);
  if (isOwnDeathEvent(event)) return Number.MAX_SAFE_INTEGER;
  return deathKey - 0.5;
}

/** Ordre chronologique de deux événements, dates connues d'abord (voir
 * `eventSortKey` pour le traitement des événements sans date) ; à égalité
 * (souvent : aucune des deux n'a de date, voir `RESIDENCE`/`MARRIAGE`/
 * `DIVORCE` sans date fréquents dans les imports GEDCOM incomplets), un
 * divorce entre deux personnes est toujours placé après leur mariage
 * (demande utilisateur) — l'ordre logique du couple prime sur l'absence de
 * date exacte. */
function makeCompareEvents(deathKey: number): (a: PersonEvent, b: PersonEvent) => number {
  return (a, b) => {
    const dateOrder = eventSortKey(a, deathKey) - eventSortKey(b, deathKey);
    if (dateOrder !== 0) return dateOrder;
    if (a.type === EVENT_TYPES.DIVORCE && b.type === EVENT_TYPES.MARRIAGE && haveSameParticipants(a, b)) {
      return 1;
    }
    if (a.type === EVENT_TYPES.MARRIAGE && b.type === EVENT_TYPES.DIVORCE && haveSameParticipants(a, b)) {
      return -1;
    }
    return 0;
  };
}

/** Première valeur exploitable d'un intervalle de dates (`start`, sinon
 * `end`) — suffisant pour un calcul d'âge, pas besoin de l'intervalle
 * complet. */
function primaryDateValue(range?: DateRange): DateValue | undefined {
  return range?.start ?? range?.end;
}

/** Âge en années révolues à `at`, compté depuis `birth` — descend au mois/
 * jour quand les deux dates les précisent, sinon se limite à la différence
 * d'années (dates saisies en généalogie n'ont souvent que l'année). */
function ageAt(birth: DateValue, at: DateValue): number {
  let age = at.year - birth.year;
  if (birth.month && at.month) {
    const beforeBirthdayThisYear =
      at.month < birth.month || (at.month === birth.month && (at.day ?? 1) < (birth.day ?? 1));
    if (beforeBirthdayThisYear) age -= 1;
  }
  return age;
}

/** Initiales (prénom + nom), pour l'avatar comme pour les puces
 * conjoint(e)/enfant — même logique que `PersonPopup`. */
function initialsOf(person: GenealogyPerson): string {
  const first = person.givenNames?.[0]?.[0];
  const last = person.surnameParts?.[0]?.[0];
  const initials = [first, last].filter(Boolean).join("");
  return (initials || person.displayForm.slice(0, 2)).toUpperCase();
}

/** Teinte pastel déterministe par personne (avatar), dérivée de son id —
 * même principe que `PaginatedPersonList`/`TreeList` (pas de helper partagé
 * dans ce projet : chaque écran porte sa propre petite copie). */
function hueFromId(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return hash % 360;
}

function genderLabel(gender: string): string {
  if (gender === "MALE") return messages.treeNew.genderMale;
  if (gender === "FEMALE") return messages.treeNew.genderFemale;
  if (gender === "NONBINARY") return messages.treeNew.genderNonbinary;
  return messages.treeNew.genderUnknown;
}

/** Conjoint(e)s de `personId`, déduits des relations UNION déjà chargées
 * côté client — pas d'appel réseau dédié. */
function findSpouses(
  personId: string,
  relations: Map<string, GenealogyRelation>,
  personById: Map<string, GenealogyPerson>,
): GenealogyPerson[] {
  const result: GenealogyPerson[] = [];
  const seen = new Set<string>();
  for (const relation of relations.values()) {
    if (relation.type !== RELATION_TYPES.UNION) continue;
    const spouseIds = relation.participations
      .filter((p) => p.role === RELATION_ROLES.SPOUSE)
      .map((p) => p.personId);
    if (!spouseIds.includes(personId)) continue;
    for (const spouseId of spouseIds) {
      if (spouseId === personId || seen.has(spouseId)) continue;
      const spouse = personById.get(spouseId);
      if (!spouse) continue;
      seen.add(spouseId);
      result.push(spouse);
    }
  }
  return result;
}

/** Enfants de `personId`, déduits des relations PARENT_CHILD déjà chargées
 * côté client — même principe que `findSpouses`. */
function findChildren(
  personId: string,
  relations: Map<string, GenealogyRelation>,
  personById: Map<string, GenealogyPerson>,
): GenealogyPerson[] {
  const result: GenealogyPerson[] = [];
  const seen = new Set<string>();
  for (const relation of relations.values()) {
    if (relation.type !== RELATION_TYPES.PARENT_CHILD) continue;
    const isParent = relation.participations.some(
      (p) => p.role === RELATION_ROLES.PARENT && p.personId === personId,
    );
    if (!isParent) continue;
    for (const participation of relation.participations) {
      if (participation.role !== RELATION_ROLES.CHILD) continue;
      if (seen.has(participation.personId)) continue;
      const child = personById.get(participation.personId);
      if (!child) continue;
      seen.add(participation.personId);
      result.push(child);
    }
  }
  return result;
}

/** Parents (père/mère) de `personId`, déduits des relations PARENT_CHILD
 * déjà chargées côté client — même principe que `findChildren`, sens
 * inverse (`personId` porte le rôle CHILD plutôt que PARENT). */
function findParents(
  personId: string,
  relations: Map<string, GenealogyRelation>,
  personById: Map<string, GenealogyPerson>,
): GenealogyPerson[] {
  const result: GenealogyPerson[] = [];
  const seen = new Set<string>();
  for (const relation of relations.values()) {
    if (relation.type !== RELATION_TYPES.PARENT_CHILD) continue;
    const isChild = relation.participations.some(
      (p) => p.role === RELATION_ROLES.CHILD && p.personId === personId,
    );
    if (!isChild) continue;
    for (const participation of relation.participations) {
      if (participation.role !== RELATION_ROLES.PARENT) continue;
      if (seen.has(participation.personId)) continue;
      const parent = personById.get(participation.personId);
      if (!parent) continue;
      seen.add(participation.personId);
      result.push(parent);
    }
  }
  return result;
}

/** Frères et sœurs de `personId` : enfants partageant au moins un parent
 * avec elle, déduits des relations PARENT_CHILD déjà chargées côté client —
 * un seul parent commun suffit (demi-frère/demi-sœur inclus), jamais
 * `personId` elle-même, jamais compté deux fois s'il partage les deux
 * parents. */
function findSiblings(
  personId: string,
  relations: Map<string, GenealogyRelation>,
  personById: Map<string, GenealogyPerson>,
): GenealogyPerson[] {
  const parentIds = findParents(personId, relations, personById).map((p) => p.id);
  const result: GenealogyPerson[] = [];
  const seen = new Set<string>([personId]);
  for (const relation of relations.values()) {
    if (relation.type !== RELATION_TYPES.PARENT_CHILD) continue;
    const isSharedParent = relation.participations.some(
      (p) => p.role === RELATION_ROLES.PARENT && parentIds.includes(p.personId),
    );
    if (!isSharedParent) continue;
    for (const participation of relation.participations) {
      if (participation.role !== RELATION_ROLES.CHILD) continue;
      if (seen.has(participation.personId)) continue;
      const sibling = personById.get(participation.personId);
      if (!sibling) continue;
      seen.add(participation.personId);
      result.push(sibling);
    }
  }
  return result;
}

/** Plage d'années affichée sous chaque personne de la famille immédiate —
 * même logique que `PaginatedPersonList.yearsOf` (pas de helper partagé
 * dans ce projet, voir `hueFromId`). */
function yearsOf(person: GenealogyPerson): string | null {
  if (person.birthYear === undefined && person.deathYear === undefined) return null;
  const birth = person.birthYear !== undefined ? String(person.birthYear) : "?";
  const death = person.deathYear !== undefined ? String(person.deathYear) : "?";
  return `${birth} – ${death}`;
}

type FamilyRole = "parent" | "child" | "sibling" | "spouse";

/** Libellé de lien affiché sous le nom (« Son père », « Sa sœur »…) —
 * demande utilisateur. Le genre grammatical suit celui du mot de la
 * relation en français (« son père »/« sa mère »), pas celui de la
 * personne du panneau : dérivé du genre de LA PERSONNE AFFICHÉE elle-même.
 * Genre inconnu/autre : retombe sur le libellé neutre du groupe plutôt que
 * de deviner. */
function relationLabel(role: FamilyRole, person: GenealogyPerson): string {
  if (role === "parent") {
    if (person.gender === "MALE") return messages.trees.genealogyPanelRelationFather;
    if (person.gender === "FEMALE") return messages.trees.genealogyPanelRelationMother;
    return messages.trees.genealogyPanelParentsLabel;
  }
  if (role === "child") {
    if (person.gender === "MALE") return messages.trees.genealogyPanelRelationSon;
    if (person.gender === "FEMALE") return messages.trees.genealogyPanelRelationDaughter;
    return messages.trees.genealogyPanelChildrenLabel;
  }
  if (role === "sibling") {
    if (person.gender === "MALE") return messages.trees.genealogyPanelRelationBrother;
    if (person.gender === "FEMALE") return messages.trees.genealogyPanelRelationSister;
    return messages.trees.genealogyPanelSiblingsLabel;
  }
  return messages.trees.genealogyPanelSpouseLabel;
}

function PersonChip({
  person,
  relation,
  onSelect,
}: {
  person: GenealogyPerson;
  relation: string;
  onSelect: (personId: string) => void;
}) {
  const years = yearsOf(person);
  return (
    <button
      type="button"
      className="genealogy-person-panel__person-chip"
      onClick={() => onSelect(person.id)}
    >
      <span
        className="genealogy-person-panel__chip-avatar"
        style={{ background: `oklch(0.52 0.1 ${hueFromId(person.id)})` }}
        aria-hidden="true"
      >
        {initialsOf(person)}
      </span>
      <div className="genealogy-person-panel__chip-info">
        <span className="genealogy-person-panel__chip-name">{person.displayForm}</span>
        <span className="genealogy-person-panel__chip-relation">{relation}</span>
        {years && <span className="genealogy-person-panel__chip-years">{years}</span>}
      </div>
    </button>
  );
}

/** Une case cliquable de la grille d'ajout (voir `AddRelationOverlay`) —
 * teinte selon le genre de la relation visée (bleu « masculin »/rose
 * « féminin », comme `person-popup-avatar-male/female`), neutre pour
 * conjoint qui n'en impose pas. `genderHint` présélectionne le genre du
 * formulaire d'ajout (voir `defaultValueFor` dans `PersonPopup`) pour les
 * cases dédoublées par genre (fils/fille, frère/sœur) — `mode` seul ne le
 * permettrait pas, `child`/`sibling` ne distinguant pas le genre. */
function AddRelationTile({
  mode,
  tone,
  label,
  genderHint,
  gridArea,
  onSelect,
}: {
  mode: AddMode;
  tone: "male" | "female" | "neutral";
  label?: string;
  genderHint?: "MALE" | "FEMALE";
  gridArea?: string;
  onSelect: (mode: AddMode, genderHint?: "MALE" | "FEMALE") => void;
}) {
  const Icon = tone === "male" ? Mars : tone === "female" ? Venus : UserPlus;

  return (
    <button
      type="button"
      className={`genealogy-add-overlay__tile genealogy-add-overlay__tile--${tone}`}
      style={gridArea ? { gridArea } : undefined}
      data-testid={`genealogy-add-overlay-${mode}${genderHint ? `-${genderHint.toLowerCase()}` : ""}`}
      onClick={() => onSelect(mode, genderHint)}
    >
      <span className="genealogy-add-overlay__tile-icon" aria-hidden="true">
        <Icon size={18} />
      </span>
      {label ?? ADD_RELATION_LABELS[mode]}
    </button>
  );
}

/** Trait(s) de connexion entre la carte centrale et un groupe de cases —
 * demande utilisateur (maquette avec traits façon arbre généalogique).
 * `axis="horizontal"` (conjoint, une seule case) : simple ligne droite dans
 * la piste-gouttière dédiée. `axis="vertical"` (père/mère, fils/fille) :
 * tracé en « fourche » à angles droits — un tronc depuis la carte centrale
 * jusqu'au milieu de la piste-gouttière, un pont horizontal à ce point
 * médian, puis une « jambe » verticale par case (`leftShown`/`rightShown`,
 * gauche = père/fils, droite = mère/fille — chacune peut être masquée
 * indépendamment côté père/mère, voir `hasFather`/`hasMother`) qui
 * redescend (ou remonte) jusqu'à son bord — sans cette dernière jambe, le
 * tracé s'arrêtait au pont horizontal, donnant l'impression d'un simple
 * « T » sans retour visible vers les cases (signalé par l'utilisateur).
 * `bridgeAt` détermine le sens : « start » (père/mère, au-dessus de la
 * personne) tronc en bas/jambes en haut ; « end » (fils/fille, en dessous)
 * tronc en haut/jambes en bas. Une seule case affichée d'un côté : le pont
 * se réduit à un demi-segment (du tronc jusqu'à cette case), pas de jambe
 * de l'autre côté. `axis="horizontal-fork"` (frère/sœur, toujours les deux
 * ensemble — voir `canAddSibling`) : même principe tourné à 90°, deux
 * "jambes" horizontales vers chaque case plutôt qu'un simple trait unique
 * qui ne touchait ni l'une ni l'autre (signalé par l'utilisateur — la case
 * `.genealogy-add-overlay__siblings` empile les deux avec un espace entre
 * elles, un trait unique au milieu ne touchait donc aucune des deux). */
function TreeConnector({
  axis,
  gridArea,
  bridgeAt,
  leftShown = true,
  rightShown = true,
}: {
  axis: "vertical" | "horizontal" | "horizontal-fork";
  gridArea: string;
  bridgeAt?: "start" | "end";
  leftShown?: boolean;
  rightShown?: boolean;
}) {
  if (axis === "horizontal") {
    return (
      <div
        className="genealogy-add-overlay__connector genealogy-add-overlay__connector--horizontal"
        style={{ gridArea }}
        aria-hidden="true"
      />
    );
  }
  if (axis === "horizontal-fork") {
    return (
      <div
        className="genealogy-add-overlay__connector genealogy-add-overlay__connector--horizontal-fork"
        style={{ gridArea }}
        aria-hidden="true"
      >
        <span className="genealogy-add-overlay__connector-slot">
          <span className="genealogy-add-overlay__connector-leg--horizontal" />
        </span>
        <span className="genealogy-add-overlay__connector-slot">
          <span className="genealogy-add-overlay__connector-leg--horizontal" />
        </span>
        <span className="genealogy-add-overlay__connector-bridge--vertical" />
        <span className="genealogy-add-overlay__connector-stem--horizontal" />
      </div>
    );
  }
  if (!leftShown && !rightShown) return null;
  const bridgeLeft = leftShown ? "25%" : "50%";
  const bridgeRight = rightShown ? "25%" : "50%";
  return (
    <div
      className={`genealogy-add-overlay__connector genealogy-add-overlay__connector--vertical genealogy-add-overlay__connector--${bridgeAt}`}
      style={{ gridArea }}
      aria-hidden="true"
    >
      <span className="genealogy-add-overlay__connector-stem" />
      <span
        className="genealogy-add-overlay__connector-bridge"
        style={{ left: bridgeLeft, right: bridgeRight }}
      />
      {leftShown && (
        <span className="genealogy-add-overlay__connector-leg genealogy-add-overlay__connector-leg--left" />
      )}
      {rightShown && (
        <span className="genealogy-add-overlay__connector-leg genealogy-add-overlay__connector-leg--right" />
      )}
    </div>
  );
}

/** Grille visuelle affichée par-dessus l'arbre (overlay plein écran) au clic
 * sur « Ajouter » — demande utilisateur (maquette fournie : père/mère
 * centrés au-dessus de la personne, frère/sœur à gauche, conjoint à droite,
 * fils/fille centrés en-dessous, avec le même espacement entre la personne
 * et chacune de ces quatre zones). Positionnement en grille CSS nommée
 * (`gridArea`) plutôt qu'en rangées flex : une case masquée (relation déjà
 * connue, voir `hasFather`/`hasMother`) libère sa zone sans décaler les
 * autres, la grille garde toujours les mêmes pistes de colonnes — c'est ce
 * qui maintient père/mère et fils/fille alignés sur l'axe vertical de la
 * carte centrale quel que soit le nombre de cases affichées. Frère et sœur
 * partagent une seule zone (`siblings`, voir `.genealogy-add-overlay__
 * siblings` dans `globals.css`) qui s'étend sur les trois lignes de la
 * grille plutôt que la seule ligne centrale : centrée sur ce bloc de trois
 * lignes (père/mère + personne + fils/fille), la paire se retrouve centrée
 * sur la hauteur de la personne SANS agrandir la ligne centrale — ce qui
 * casserait l'égalité des espacements au-dessus/en-dessous d'elle. La
 * fratrie reste soumise à `canAddSibling` (mêmes règles que l'ancien menu
 * déroulant qu'elle remplace) : sans parent connu, il n'y a rien à quoi la
 * rattacher. Exportée : réutilisée telle quelle par
 * `features/persons/AddRelationButton` (fiche personne) pour ouvrir la même
 * grille visuelle que depuis l'arbre, plutôt qu'un menu dérivé qui aurait pu
 * diverger. */
export function AddRelationOverlay({
  person,
  hasFather,
  hasMother,
  canAddSibling,
  onSelect,
  onClose,
}: {
  person: GenealogyPerson;
  hasFather: boolean;
  hasMother: boolean;
  canAddSibling: boolean;
  onSelect: (mode: AddMode, genderHint?: "MALE" | "FEMALE") => void;
  onClose: () => void;
}) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  /** Bordure de la carte centrale colorée selon le genre de la personne —
   * demande utilisateur, même code couleur que les cases autour (voir
   * `AddRelationTile.tone`). */
  const centerTone = person.gender === "MALE" ? "male" : person.gender === "FEMALE" ? "female" : "neutral";
  /** Bordure de la case « Ajouter un conjoint » colorée selon le genre
   * OPPOSÉ à celui de la personne affichée — demande utilisateur (simple
   * indication visuelle par défaut ; le formulaire d'ajout laisse toujours
   * choisir le genre du conjoint, rien n'empêche une union de même genre
   * dans les données). Genre de la personne inconnu/autre : retombe sur
   * neutre, aucune supposition. */
  const spouseTone = person.gender === "MALE" ? "female" : person.gender === "FEMALE" ? "male" : "neutral";

  return createPortal(
    <div
      className="genealogy-add-overlay-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="genealogy-add-overlay"
        role="dialog"
        aria-modal="true"
        aria-label={messages.trees.genealogyAddMenuTitle}
        data-testid="genealogy-add-overlay"
      >
        <button type="button" className="genealogy-add-overlay__close" onClick={onClose}>
          {messages.trees.genealogyClosePopup}
          <X aria-hidden="true" size={14} />
        </button>
        <div className="genealogy-add-overlay__grid">
          {!hasFather && (
            <AddRelationTile mode="father" tone="male" gridArea="father" onSelect={onSelect} />
          )}
          {!hasMother && (
            <AddRelationTile mode="mother" tone="female" gridArea="mother" onSelect={onSelect} />
          )}
          <TreeConnector
            axis="vertical"
            bridgeAt="start"
            gridArea="parentConnector"
            leftShown={!hasFather}
            rightShown={!hasMother}
          />
          {canAddSibling && (
            <>
              <div className="genealogy-add-overlay__siblings" style={{ gridArea: "siblings" }}>
                <AddRelationTile
                  mode="sibling"
                  tone="male"
                  genderHint="MALE"
                  label={messages.trees.genealogyAddBrother}
                  onSelect={onSelect}
                />
                <AddRelationTile
                  mode="sibling"
                  tone="female"
                  genderHint="FEMALE"
                  label={messages.trees.genealogyAddSister}
                  onSelect={onSelect}
                />
              </div>
              <TreeConnector axis="horizontal-fork" gridArea="siblingsConnector" />
            </>
          )}
          <div
            className={`genealogy-add-overlay__center genealogy-add-overlay__center--${centerTone}`}
            style={{ gridArea: "center" }}
          >
            <span
              className="genealogy-add-overlay__center-avatar"
              style={{ background: `oklch(0.52 0.1 ${hueFromId(person.id)})` }}
              aria-hidden="true"
            >
              {initialsOf(person)}
            </span>
            <span className="genealogy-add-overlay__center-name">{person.displayForm}</span>
            {(person.birthYear !== undefined || person.deathYear !== undefined) && (
              <span className="genealogy-add-overlay__center-years">
                {person.birthYear !== undefined && (
                  <span>
                    {messages.trees.genealogyBirthLabel} {person.birthYear}
                  </span>
                )}
                {person.deathYear !== undefined && (
                  <span>
                    {messages.trees.genealogyDeathLabel} {person.deathYear}
                  </span>
                )}
              </span>
            )}
          </div>
          <TreeConnector axis="horizontal" gridArea="spouseConnector" />
          <AddRelationTile mode="spouse" tone={spouseTone} gridArea="spouse" onSelect={onSelect} />
          <TreeConnector axis="vertical" bridgeAt="end" gridArea="childConnector" />
          <AddRelationTile
            mode="child"
            tone="male"
            genderHint="MALE"
            label={messages.trees.genealogyAddSon}
            gridArea="son"
            onSelect={onSelect}
          />
          <AddRelationTile
            mode="child"
            tone="female"
            genderHint="FEMALE"
            label={messages.trees.genealogyAddDaughter}
            gridArea="daughter"
            onSelect={onSelect}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Bouton « Ajouter » de la rangée d'actions (Profil/Modifier/Ajouter) —
 * demande utilisateur. Ouvre la grille visuelle `AddRelationOverlay`
 * (par-dessus l'arbre, avec overlay) plutôt qu'un simple menu déroulant : le
 * choix ouvre ensuite le popup détail existant directement sur ce
 * formulaire d'ajout (voir `onAddRelation`/`popupInitialMode` côté
 * `GenealogyTreeLoader`) plutôt que de dupliquer ce flux ici. */
function AddRelationButton({
  person,
  hasFather,
  hasMother,
  canAddSibling,
  onSelect,
}: {
  person: GenealogyPerson;
  hasFather: boolean;
  hasMother: boolean;
  canAddSibling: boolean;
  onSelect: (mode: AddMode, genderHint?: "MALE" | "FEMALE") => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="genealogy-person-panel__action"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <span className="genealogy-person-panel__action-icon">
          <UserPlus aria-hidden="true" size={18} />
        </span>
        {messages.trees.genealogyAddMenuTitle}
      </button>
      {open && (
        <AddRelationOverlay
          person={person}
          hasFather={hasFather}
          hasMother={hasMother}
          canAddSibling={canAddSibling}
          onSelect={(mode, genderHint) => {
            setOpen(false);
            onSelect(mode, genderHint);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/** Section repliable du panneau (Famille immédiate, Événements) — demande
 * utilisateur. Repliée/dépliée indépendamment pour chaque section, état
 * perdu à la fermeture du panneau (pas de persistance, comme le reste de
 * l'état d'affichage du panneau). */
function CollapsibleSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return (
    <div className="genealogy-person-panel__section">
      <button
        type="button"
        className="genealogy-person-panel__section-title"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {title}
        <ChevronDown
          aria-hidden="true"
          size={14}
          className={`genealogy-person-panel__section-chevron${
            open ? "" : " genealogy-person-panel__section-chevron--closed"
          }`}
        />
      </button>
      {open && children}
    </div>
  );
}

export function GenealogyPersonPanel({
  open,
  treeId,
  personId,
  personById,
  relations,
  onClose,
  onOpenDetails,
  onSelectPerson,
  onAddRelation,
  canMerge,
}: {
  open: boolean;
  treeId: string;
  personId: string | null;
  personById: Map<string, GenealogyPerson>;
  relations: Map<string, GenealogyRelation>;
  onClose: () => void;
  onOpenDetails: (personId: string) => void;
  /** Clic sur une personne de la famille immédiate (voir `PersonChip`) :
   * recentre l'arbre sur elle et fait basculer le panneau sur ses propres
   * informations — demande utilisateur ("cliquer dessus pour que le bandeau
   * à gauche se mette à jour"). */
  onSelectPerson: (personId: string) => void;
  /** Choix fait dans le menu « Ajouter » (voir `AddRelationButton`) — ouvre
   * le popup détail directement sur ce formulaire d'ajout. `genderHint`
   * distingue les cases dédoublées par genre (fils/fille, frère/sœur, voir
   * `AddRelationTile`) : `mode` seul ne le permet pas, `child`/`sibling` ne
   * portant aucune information de genre. */
  onAddRelation: (personId: string, mode: AddMode, genderHint?: "MALE" | "FEMALE") => void;
  /** Affiche l'action « Fusionner » (doublons) — réservée aux rôles pouvant supprimer. */
  canMerge?: boolean;
}) {
  const person = personId ? personById.get(personId) : undefined;
  const [detail, setDetail] = useState<PersonDetail | null>(null);
  const [kinshipLabel, setKinshipLabel] = useState<string | null>(null);
  const [events, setEvents] = useState<PersonEvent[]>([]);
  const [relativeEvents, setRelativeEvents] = useState<PersonEvent[]>([]);
  // Bascule "Ses événements" (par défaut) / "Tous les événements" de la
  // section Événements (demande utilisateur) — même mécanique que
  // `PersonChronology.scope`, mais limitée ici à la famille immédiate déjà
  // connue du panneau (parents, conjoint(e)s, enfants), pas toute la
  // chronologie familiale au sens large.
  const [eventScope, setEventScope] = useState<"own" | "all">("own");

  const parents = personId ? findParents(personId, relations, personById) : [];
  const spouses = personId ? findSpouses(personId, relations, personById) : [];
  const children = personId ? findChildren(personId, relations, personById) : [];
  const siblings = personId ? findSiblings(personId, relations, personById) : [];
  const relativeIds = [...parents, ...spouses, ...children, ...siblings]
    .map((p) => p.id)
    .filter((id, index, all) => all.indexOf(id) === index);

  // Chargée seulement à l'ouverture (naissance/décès/photo, absents du
  // `GenealogyPerson` déjà en mémoire — voir `tree-v3.ts`), pas à chaque
  // rendu ni tant que le panneau est fermé.
  useEffect(() => {
    if (!open || !personId) return;
    let cancelled = false;
    setDetail(null);
    fetch(`/api/v1/persons/${personId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { person?: PersonDetail } | null) => {
        if (!cancelled && body?.person) setDetail(body.person);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, personId]);

  // Lien de parenté avec la personne source de l'arbre (« Votre père »,
  // « Votre tante »… — voir `computeKinshipLabel`), affiché dans l'en-tête.
  // Calculé côté serveur (édges + genres de tout l'arbre nécessaires, pas
  // seulement le voisinage déjà chargé côté client — voir la route).
  // `null` sans lien de sang connu (alliance) ou sans souche définie pour
  // l'arbre : l'en-tête n'affiche alors rien plutôt qu'un libellé erroné.
  useEffect(() => {
    if (!open || !personId) return;
    let cancelled = false;
    setKinshipLabel(null);
    fetch(`/api/v1/trees/${encodeURIComponent(treeId)}/kinship?personId=${encodeURIComponent(personId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { label?: string | null } | null) => {
        if (!cancelled && body) setKinshipLabel(body.label ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, treeId, personId]);

  // Événements de cette personne (naissance, mariage, décès…) pour la
  // timeline — filtrés côté serveur (voir `personId` sur la route), pas
  // dérivés de `detail.birth`/`detail.death` : ceux-ci ne couvrent que ces
  // deux types, alors que la timeline doit pouvoir afficher tout type de
  // fait (mariage compris).
  useEffect(() => {
    if (!open || !personId) return;
    let cancelled = false;
    setEvents([]);
    fetch(`/api/v1/events?treeId=${encodeURIComponent(treeId)}&personId=${encodeURIComponent(personId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { events?: PersonEvent[] } | null) => {
        if (!cancelled && body?.events) setEvents(body.events);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, treeId, personId]);

  // Événements de la famille immédiate (parents, conjoint(e)s, enfants) —
  // chargés seulement quand le panneau est ouvert, en plus des événements
  // propres ci-dessus ; `relativeIds` (calculé plus haut) ne dépend que des
  // relations déjà en mémoire, jamais d'un état chargé par cet effet — pas
  // de risque de boucle. Chargés indépendamment de `eventScope` : le
  // panneau garde ces événements en mémoire une fois récupérés, pour ne pas
  // les recharger à chaque bascule du toggle.
  const relativeIdsKey = relativeIds.join(",");
  useEffect(() => {
    if (!open || relativeIds.length === 0) {
      setRelativeEvents([]);
      return;
    }
    let cancelled = false;
    Promise.all(
      relativeIds.map((relativePersonId) =>
        fetch(
          `/api/v1/events?treeId=${encodeURIComponent(treeId)}&personId=${encodeURIComponent(relativePersonId)}`,
        )
          .then((res) => (res.ok ? res.json() : null))
          .then((body: { events?: PersonEvent[] } | null) =>
            (body?.events ?? []).map((event) => ({ ...event, relativePersonId })),
          )
          .catch(() => []),
      ),
    ).then((results) => {
      if (!cancelled) setRelativeEvents(results.flat());
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, treeId, relativeIdsKey]);

  const hasFamily =
    parents.length > 0 || spouses.length > 0 || children.length > 0 || siblings.length > 0;
  const hasBirthEvent = Boolean(detail?.birth && (detail.birth.date || detail.birth.place));
  const hasDeathEvent = Boolean(
    detail && !detail.living && detail.death && (detail.death.date || detail.death.place),
  );
  const birthDateValue = primaryDateValue(detail?.birth?.date);
  const deathDateValue = primaryDateValue(detail?.death?.date);
  /** Un événement daté avant la naissance ou après le décès de la personne
   * du panneau n'a rien à faire dans SA chronologie (demande utilisateur) —
   * y compris un événement d'un proche affiché en mode « Tous les
   * événements » : la naissance d'un parent, forcément antérieure à celle
   * de son enfant, n'a pas sa place dans la vie de cet enfant. Sans date
   * propre (nombreux imports GEDCOM incomplets, voir `RESIDENCE`/`MARRIAGE`
   * sans date), impossible à situer : conservé plutôt qu'exclu par excès de
   * prudence. */
  function isWithinOwnLifespan(event: PersonEvent): boolean {
    const eventDateValue = primaryDateValue(event.date);
    if (!eventDateValue) return true;
    if (birthDateValue && rangeSortKey({ start: eventDateValue }) < rangeSortKey({ start: birthDateValue })) {
      return false;
    }
    if (deathDateValue && rangeSortKey({ start: eventDateValue }) > rangeSortKey({ start: deathDateValue })) {
      return false;
    }
    return true;
  }
  const ownEventsInLifespan = events.filter(isWithinOwnLifespan);
  // Un événement partagé (ex. mariage de deux proches, ou événement où cette
  // personne participe aussi) peut apparaître dans plusieurs des requêtes
  // ci-dessus — dédoublonné par id (une `Map` conserve la première
  // occurrence rencontrée) pour ne jamais l'afficher deux fois.
  const dedupedRelativeEvents = [...new Map(relativeEvents.map((e) => [e.id, e])).values()]
    .filter((event) => !ownEventsInLifespan.some((own) => own.id === event.id))
    .filter(isWithinOwnLifespan);
  const visibleEvents =
    eventScope === "all" ? [...ownEventsInLifespan, ...dedupedRelativeEvents] : ownEventsInLifespan;
  const sortedEvents = [...visibleEvents].sort(makeCompareEvents(deathSortKey(visibleEvents)));

  /** Âge affiché après le nom de l'événement (demande utilisateur) — jamais
   * pour la naissance elle-même (toujours 0), jamais pour l'événement d'un
   * proche (sa propre date de naissance n'est pas chargée ici), et seulement
   * quand l'événement a une date propre et que la date de naissance de la
   * personne du panneau est connue (sinon rien à calculer). */
  function ageLabelFor(event: PersonEvent): string | null {
    if (event.type === EVENT_TYPES.BIRTH || event.relativePersonId) return null;
    const eventDateValue = primaryDateValue(event.date);
    if (!eventDateValue || !birthDateValue) return null;
    const age = ageAt(birthDateValue, eventDateValue);
    if (age < 0) return null;
    return messages.trees.genealogyPanelEventAge.replace("{age}", String(age));
  }

  return (
    <aside
      className={`genealogy-person-panel${open ? " genealogy-person-panel--open" : ""}`}
      aria-hidden={!open}
      data-testid="genealogy-person-panel"
    >
      <button type="button" className="genealogy-person-panel__close" onClick={onClose}>
        <ChevronLeft aria-hidden="true" size={14} />
        {messages.trees.genealogyPanelClose}
      </button>

      {!person ? (
        <p className="genealogy-person-panel__empty">{messages.trees.genealogyPanelEmpty}</p>
      ) : (
        <>
          <div className="genealogy-person-panel__header">
            <span
              className="genealogy-person-panel__avatar"
              style={{ background: `oklch(0.52 0.1 ${hueFromId(person.id)})` }}
              aria-hidden="true"
            >
              {detail?.photoMediaId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/v1/media/${detail.photoMediaId}`} alt="" />
              ) : (
                initialsOf(person)
              )}
            </span>
            <div>
              <div className="genealogy-person-panel__name">{person.displayForm}</div>
              <div className="genealogy-person-panel__status">
                <span className="genealogy-person-panel__status-dot" aria-hidden="true" />
                {detail !== null && (
                  <>
                    {detail.living ? messages.treeNew.statusLiving : messages.treeNew.statusDeceased}
                    {" · "}
                  </>
                )}
                {genderLabel(person.gender)}
              </div>
              {kinshipLabel && (
                <div className="genealogy-person-panel__kinship">{kinshipLabel}</div>
              )}
            </div>
          </div>

          {(hasBirthEvent || hasDeathEvent) && (
            <div className="genealogy-person-panel__facts">
              {hasBirthEvent && (
                <div className="genealogy-person-panel__fact">
                  <span className="genealogy-person-panel__fact-label">
                    {messages.trees.genealogyBirthLabel}
                  </span>
                  <span>
                    {[
                      detail?.birth?.date ? formatDateRange(detail.birth.date) : null,
                      detail?.birth?.place,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
              )}
              {hasDeathEvent && (
                <div className="genealogy-person-panel__fact">
                  <span className="genealogy-person-panel__fact-label">
                    {messages.trees.genealogyDeathLabel}
                  </span>
                  <span>
                    {[
                      detail?.death?.date ? formatDateRange(detail.death.date) : null,
                      detail?.death?.place,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="genealogy-person-panel__actions">
            <Link href={`/people/${person.slug}`} className="genealogy-person-panel__action">
              <span className="genealogy-person-panel__action-icon">
                <IdCard aria-hidden="true" size={18} />
              </span>
              {messages.trees.genealogyViewProfile}
            </Link>
            <button
              type="button"
              className="genealogy-person-panel__action"
              onClick={() => onOpenDetails(person.id)}
            >
              <span className="genealogy-person-panel__action-icon">
                <Pencil aria-hidden="true" size={18} />
              </span>
              {messages.trees.genealogyQuickEdit}
            </button>
            {canMerge && (
              <MergePersonModal
                key={person.id}
                personId={person.id}
                treeId={treeId}
                onMerged={() => window.location.reload()}
                renderTrigger={(openModal) => (
                  <button
                    type="button"
                    className="genealogy-person-panel__action"
                    onClick={openModal}
                    data-testid="panel-merge-person"
                  >
                    <span className="genealogy-person-panel__action-icon">
                      <GitMerge aria-hidden="true" size={18} />
                    </span>
                    {messages.persons.mergeAction}
                  </button>
                )}
              />
            )}
            <AddRelationButton
              person={person}
              hasFather={parents.some((parent) => parent.gender === "MALE")}
              hasMother={parents.some((parent) => parent.gender === "FEMALE")}
              canAddSibling={parents.length > 0}
              onSelect={(mode, genderHint) => onAddRelation(person.id, mode, genderHint)}
            />
          </div>

          <CollapsibleSection title={messages.trees.genealogyPanelFamilyTitle}>
            {!hasFamily ? (
              <p className="genealogy-person-panel__empty">{messages.trees.genealogyPanelNoFamily}</p>
            ) : (
              <>
                {parents.length > 0 && (
                  <div className="genealogy-person-panel__group">
                    <div className="genealogy-person-panel__group-label">
                      {messages.trees.genealogyPanelParentsLabel}
                    </div>
                    <div className="genealogy-person-panel__group-people">
                      {parents.map((parent) => (
                        <PersonChip
                          key={parent.id}
                          person={parent}
                          relation={relationLabel("parent", parent)}
                          onSelect={onSelectPerson}
                        />
                      ))}
                    </div>
                  </div>
                )}
                {spouses.length > 0 && (
                  <div className="genealogy-person-panel__group">
                    <div className="genealogy-person-panel__group-label">
                      {messages.trees.genealogyPanelSpouseLabel}
                    </div>
                    <div className="genealogy-person-panel__group-people">
                      {spouses.map((spouse) => (
                        <PersonChip
                          key={spouse.id}
                          person={spouse}
                          relation={relationLabel("spouse", spouse)}
                          onSelect={onSelectPerson}
                        />
                      ))}
                    </div>
                  </div>
                )}
                {siblings.length > 0 && (
                  <div className="genealogy-person-panel__group">
                    <div className="genealogy-person-panel__group-label">
                      {messages.trees.genealogyPanelSiblingsLabel}
                    </div>
                    <div className="genealogy-person-panel__group-people">
                      {siblings.map((sibling) => (
                        <PersonChip
                          key={sibling.id}
                          person={sibling}
                          relation={relationLabel("sibling", sibling)}
                          onSelect={onSelectPerson}
                        />
                      ))}
                    </div>
                  </div>
                )}
                {children.length > 0 && (
                  <div className="genealogy-person-panel__group">
                    <div className="genealogy-person-panel__group-label">
                      {messages.trees.genealogyPanelChildrenLabel}
                    </div>
                    <div className="genealogy-person-panel__group-people">
                      {children.map((child) => (
                        <PersonChip
                          key={child.id}
                          person={child}
                          relation={relationLabel("child", child)}
                          onSelect={onSelectPerson}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </CollapsibleSection>

          <CollapsibleSection title={messages.trees.genealogyPanelEventsTitle}>
            {hasFamily && (
              <div className="chronology-scope-row">
                <label className="chronology-scope-toggle">
                  <span className="chronology-scope-toggle-label">
                    {eventScope === "all"
                      ? messages.events.chronologyFilterAll
                      : messages.events.chronologyFilterOwn}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={eventScope === "all"}
                    className="switch"
                    onClick={() => setEventScope(eventScope === "all" ? "own" : "all")}
                  >
                    <span className="switch-thumb" aria-hidden="true" />
                  </button>
                </label>
              </div>
            )}
            {sortedEvents.length === 0 ? (
              <p className="genealogy-person-panel__empty">{messages.trees.genealogyPanelNoEvents}</p>
            ) : (
              <div className="genealogy-person-panel__timeline">
                <div className="genealogy-person-panel__timeline-line" aria-hidden="true" />
                {sortedEvents.map((event) => {
                  const ageLabel = ageLabelFor(event);
                  const relativePerson = event.relativePersonId
                    ? personById.get(event.relativePersonId)
                    : undefined;
                  const otherNames = otherParticipants(event, event.relativePersonId ?? personId ?? "");
                  const isDeath = DEATH_TYPES.has(event.type);
                  const isBirth = event.type === EVENT_TYPES.BIRTH;
                  return (
                    <div className="genealogy-person-panel__event" key={event.id}>
                      <span
                        className={
                          isDeath
                            ? "genealogy-person-panel__event-dot genealogy-person-panel__event-dot--death"
                            : isBirth
                              ? "genealogy-person-panel__event-dot genealogy-person-panel__event-dot--birth"
                              : "genealogy-person-panel__event-dot"
                        }
                        aria-hidden="true"
                      />
                      {event.date && (
                        <div className="genealogy-person-panel__event-year">
                          {formatDateRange(event.date)}
                        </div>
                      )}
                      <div
                        className={
                          isDeath
                            ? "genealogy-person-panel__event-label genealogy-person-panel__event-label--death"
                            : "genealogy-person-panel__event-label"
                        }
                      >
                        {eventLabel(event)}
                        {otherNames.length > 0 && (
                          <span className="genealogy-person-panel__event-age">
                            {" "}
                            {withNameNode(
                              messages.events.withPersonSuffix,
                              <PersonNameLinks persons={otherNames} onSelect={onSelectPerson} />,
                            )}
                          </span>
                        )}
                        {ageLabel && (
                          <span className="genealogy-person-panel__event-age"> {ageLabel}</span>
                        )}
                        {relativePerson && (
                          <span className="genealogy-person-panel__event-age">
                            {" "}
                            {withNameNode(
                              messages.events.ofPersonSuffix,
                              <PersonNameLink
                                id={relativePerson.id}
                                name={relativePerson.displayForm}
                                onSelect={onSelectPerson}
                              />,
                            )}
                          </span>
                        )}
                      </div>
                      {event.place && (
                        <div className="genealogy-person-panel__event-place">{event.place.name}</div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CollapsibleSection>
        </>
      )}
    </aside>
  );
}
