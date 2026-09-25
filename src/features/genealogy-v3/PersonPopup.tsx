"use client";

// Fork "v3" de `features/genealogy/PersonPopup.tsx` (moteur existant, non
// modifié) : ajoute uniquement le bouton "Afficher son arbre généalogique"
// (`onSwitchPivot`, changement de pivot éphémère) à côté du bouton étoile
// existant (persiste la personne souche par défaut de l'arbre en base).
//
// Popup détail affiché au clic sur une fiche de l'arbre généalogique (voir
// `GenealogyTree`/`GenealogyTreeLoader`) : remplace la navigation directe
// vers `/people/[slug]` par un aperçu (photo, naissance/décès) et un menu
// d'actions d'ajout (conjoint, enfant, père/mère, frère/sœur) — la
// navigation vers la fiche complète reste possible via le bouton « Profil ».

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Mars, Venus, User, X, Star, MoveUpRight } from "lucide-react";
import { messages } from "@/i18n/messages";
import { Button } from "@/features/ui/Button";
import { formatDateRange, type DateRange } from "@/lib/domain/dates/date";
import { parseDateText, formatDateValueForInput } from "@/lib/domain/dates/date-input";
import {
  PersonQuickAddForm,
  buildPersonDraftPayload,
  emptyPersonQuickAddValue,
  isPersonQuickAddValueValid,
  type PersonQuickAddValue,
} from "@/features/persons/PersonQuickAddForm";
import type { GenealogyPerson, GenealogyRelation } from "@/lib/domain/genealogy-v3/tree-v3";

type PersonDetail = {
  name: { givenNames: string[]; surnameParts: string[]; prefix?: string; suffix?: string };
  gender: string;
  birth?: { date?: DateRange; place?: string };
  death?: { date?: DateRange; place?: string };
  living: boolean;
  photoMediaId?: string;
};

export type AddMode = "spouse" | "child" | "father" | "mother" | "sibling";
type Mode = "detail" | AddMode | "edit";

/** Texte de date (voir `DateValueField`/`formatDateValueForInput`) extrait
 * d'une `DateRange`, pour préremplir le formulaire de modification rapide. */
function dateTextOf(range?: DateRange): string {
  return formatDateValueForInput(range?.start ?? range?.end);
}

/** Initiales (prénom + nom) affichées dans l'avatar du popup quand la
 * personne n'a pas de photo — reprend `displayForm` en dernier recours si
 * les tableaux de nom sont vides. */
function initialsOf(person: GenealogyPerson): string {
  const first = person.givenNames?.[0]?.[0];
  const last = person.surnameParts?.[0]?.[0];
  const initials = [first, last].filter(Boolean).join("");
  return (initials || person.displayForm.slice(0, 2)).toUpperCase();
}

type CreatedPersonPayload = {
  id: string;
  slug: string;
  gender: string;
  name: { givenNames: string[]; surnameParts: string[]; displayForm: string };
};

type CreatedRelationPayload = {
  id: string;
  type: string;
  participations: { personId: string; role: string }[];
};

function toGenealogyPerson(created: CreatedPersonPayload): GenealogyPerson {
  return {
    id: created.id,
    slug: created.slug,
    displayForm: created.name.displayForm,
    gender: created.gender,
    givenNames: created.name.givenNames,
    surnameParts: created.name.surnameParts,
  };
}

function toGenealogyRelation(created: CreatedRelationPayload): GenealogyRelation {
  return {
    id: created.id,
    type: created.type,
    participations: created.participations.map((p) => ({ personId: p.personId, role: p.role })),
  };
}

const ADD_LABELS: Record<AddMode, string> = {
  spouse: messages.trees.genealogyAddSpouse,
  child: messages.trees.genealogyAddChild,
  father: messages.trees.genealogyAddFather,
  mother: messages.trees.genealogyAddMother,
  sibling: messages.trees.genealogyAddSibling,
};

/** `genderHint` présélectionne le genre pour les modes qui n'en portent pas
 * intrinsèquement (`child`/`sibling`) — voir les cases fils/fille et
 * frère/sœur de `GenealogyPersonPanel.AddRelationOverlay`, qui partagent
 * respectivement ces deux modes plutôt que d'en introduire de nouveaux. */
function defaultValueFor(mode: AddMode, genderHint?: "MALE" | "FEMALE"): PersonQuickAddValue {
  const value = emptyPersonQuickAddValue();
  if (mode === "father") return { ...value, gender: "MALE" };
  if (mode === "mother") return { ...value, gender: "FEMALE" };
  if (genderHint) return { ...value, gender: genderHint };
  return value;
}

/** Options du menu « Ajouter » (conjoint/enfant/père/mère/frère-sœur) — la
 * fratrie n'est proposée que si la personne a déjà des parents connus. */
function addMenuItems(canAddSibling: boolean): AddMode[] {
  const items: AddMode[] = ["spouse", "child", "father", "mother"];
  if (canAddSibling) items.push("sibling");
  return items;
}

/**
 * Bouton « Ajouter » à menu déroulant listant les flux d'ajout disponibles
 * (conjoint/enfant/père/mère/frère-sœur) — même mécanique que
 * `SwitchSpouseButton` (`GenealogyTree.tsx`) : fermeture au clic en dehors ou
 * à l'Échap. Utilisé dans l'aperçu détail du popup (arbre) et, exporté,
 * directement comme bouton « Ajouter une relation » de la fiche personne
 * (voir `AddRelationButton`) — le menu s'affiche alors en premier, avant le
 * popup d'ajout, sans passer par l'aperçu détail.
 */
export function AddMenuButton({
  canAddSibling,
  onSelect,
  label,
  variant = "ghost",
  testId,
}: {
  canAddSibling: boolean;
  onSelect: (mode: AddMode) => void;
  /** Contenu du bouton déclencheur — « Ajouter » dans l'arbre, « Ajouter une
   * relation » (avec icône) sur la fiche personne. */
  label?: ReactNode;
  variant?: "ghost" | "outline" | "primary" | "accent-soft";
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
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
    <div className="person-popup-add-wrap" ref={containerRef}>
      <Button
        type="button"
        variant={variant}
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid={testId ?? "person-popup-add-menu-btn"}
        onClick={() => setOpen((prev) => !prev)}
      >
        {label ?? messages.trees.genealogyAddMenuTitle}
      </Button>
      {open && (
        <ul
          className="person-popup-add-menu"
          role="menu"
          aria-labelledby={menuTitleId}
          data-testid="person-popup-add-menu"
        >
          <li id={menuTitleId} role="presentation" className="person-popup-add-menu-title">
            {messages.trees.genealogyAddMenuTitle}
          </li>
          {addMenuItems(canAddSibling).map((mode) => (
            <li key={mode} role="none">
              <button
                type="button"
                role="menuitem"
                className="person-popup-add-menu-item"
                data-testid={`person-popup-add-${mode}`}
                onClick={() => {
                  setOpen(false);
                  onSelect(mode);
                }}
              >
                {ADD_LABELS[mode]}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PersonPopup({
  treeId,
  person,
  canAddSibling,
  activeSpouseId,
  initialMode,
  initialGender,
  onClose,
  onAdded,
  onEdited,
  isCenter,
  onCenterChanged,
  onSwitchPivot,
}: {
  treeId: string;
  person: GenealogyPerson;
  canAddSibling: boolean;
  /** Ouvre directement un formulaire d'ajout (au lieu de la vue détail) —
   * déclenché par une boîte d'ajout de parent affichée inline sur l'arbre
   * (voir `GenealogyTree.onAddParent`) quand la personne n'a aucun parent
   * connu, ou par le menu « Ajouter une relation » de la fiche personne
   * (voir `AddRelationButton`), qui choisit déjà le type avant d'ouvrir ce
   * popup — l'aperçu détail y serait redondant. */
  initialMode?: AddMode;
  /** Genre présélectionné du formulaire d'ajout ouvert via `initialMode` —
   * seul cas où `mode` seul ne suffit pas à déterminer le genre par défaut
   * (voir `defaultValueFor`) : les cases fils/fille et frère/sœur de
   * `GenealogyPersonPanel.AddRelationOverlay` partagent respectivement les
   * modes `child`/`sibling`. */
  initialGender?: "MALE" | "FEMALE";
  /** Conjoint actuellement affiché à côté de `person` (voir
   * `GenealogyTreeLoader.findActiveSpouseId`) : transmis explicitement à
   * l'ajout d'enfant pour qu'il soit relié aux DEUX parents sans ambiguïté,
   * même si `person` a plusieurs conjoints connus en base (une seule union
   * est "active" à la fois — voir itération 16a). */
  activeSpouseId?: string;
  onClose: () => void;
  onAdded: (result: { persons: GenealogyPerson[]; relations: GenealogyRelation[] }) => void;
  /** Personne modifiée (nom/genre) via la modification rapide (voir
   * `submitEdit`) — distinct de `onAdded` : ne doit incrémenter ni le
   * compteur total de personnes ni les indicateurs de frontière, seulement
   * remplacer l'entrée existante. */
  onEdited: (person: GenealogyPerson) => void;
  /** Vrai si `person` est la personne centrale de l'arbre (voir
   * `PersonBlock.isCenter`, même donnée `Tree.rootPersonId`) — même notion
   * que sur la fiche complète (`/people/[slug]`, itération 16l), rendue
   * accessible ici aussi : la fiche popup est le point de contact le plus
   * fréquent avec l'arbre, la rendre disponible seulement sur la page dédiée
   * la rendait peu découvrable. */
  isCenter: boolean;
  onCenterChanged: (personId: string) => void;
  /** v3 : change le pivot éphémère de l'arbre sur cette personne
   * ("Afficher son arbre généalogique") — distinct de `onCenterChanged`
   * (persiste la personne souche par défaut de l'arbre en base). */
  onSwitchPivot?: (personId: string) => void;
}) {
  const t = messages;
  const titleId = useId();
  const [detail, setDetail] = useState<PersonDetail | null>(null);
  const [mode, setMode] = useState<Mode>(initialMode ?? "detail");
  const [draft, setDraft] = useState<PersonQuickAddValue>(
    initialMode ? defaultValueFor(initialMode, initialGender) : emptyPersonQuickAddValue(),
  );
  const [status, setStatus] = useState<"idle" | "saving" | "error">("idle");
  const [centerStatus, setCenterStatus] = useState<"idle" | "saving" | "error">("idle");

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/v1/persons/${person.id}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { person?: PersonDetail } | null) => {
        if (!cancelled && body?.person) setDetail(body.person);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [person.id]);

  function openAdd(addMode: AddMode) {
    setDraft(defaultValueFor(addMode));
    setStatus("idle");
    setMode(addMode);
  }

  function backToDetail() {
    setMode("detail");
    setStatus("idle");
  }

  function openEdit() {
    if (!detail) return;
    setDraft({
      givenNames: detail.name.givenNames.join(" "),
      surnameParts: detail.name.surnameParts.join(" "),
      prefix: detail.name.prefix ?? "",
      suffix: detail.name.suffix ?? "",
      gender: detail.gender,
      lifeStatus: detail.living ? "LIVING" : detail.death ? "DECEASED" : "UNKNOWN",
      birthDate: dateTextOf(detail.birth?.date),
      birthPlace: detail.birth?.place ?? "",
      deathDate: dateTextOf(detail.death?.date),
      deathPlace: detail.death?.place ?? "",
    });
    setStatus("idle");
    setMode("edit");
  }

  async function submitEdit() {
    setStatus("saving");
    const payload = buildPersonDraftPayload(draft);
    try {
      const res = await fetch(`/api/v1/persons/${person.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error();
      const body = (await res.json()) as { person: CreatedPersonPayload };
      onEdited(toGenealogyPerson(body.person));
      const birthDate = parseDateText(draft.birthDate);
      const deathDate = parseDateText(draft.deathDate);
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              name: body.person.name,
              gender: body.person.gender,
              birth: {
                date:
                  birthDate.ok && birthDate.value
                    ? { start: birthDate.value }
                    : undefined,
                place: draft.birthPlace || undefined,
              },
              death:
                draft.lifeStatus === "DECEASED"
                  ? {
                      date:
                        deathDate.ok && deathDate.value
                          ? { start: deathDate.value }
                          : undefined,
                      place: draft.deathPlace || undefined,
                    }
                  : undefined,
              living: draft.lifeStatus !== "DECEASED",
            }
          : prev,
      );
      setMode("detail");
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  async function handleSetCenter() {
    setCenterStatus("saving");
    try {
      const res = await fetch(`/api/v1/trees/${treeId}/root-person`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ personId: person.id }),
      });
      if (!res.ok) throw new Error();
      onCenterChanged(person.id);
      setCenterStatus("idle");
    } catch {
      setCenterStatus("error");
    }
  }

  async function submitAdd(addMode: AddMode) {
    setStatus("saving");
    const payload = buildPersonDraftPayload(draft);
    try {
      if (addMode === "spouse") {
        const res = await fetch(`/api/v1/trees/${treeId}/spouse`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ personId: person.id, person: payload }),
        });
        if (!res.ok) throw new Error();
        const body = (await res.json()) as { spouse: CreatedPersonPayload; relation: CreatedRelationPayload };
        onAdded({
          persons: [toGenealogyPerson(body.spouse)],
          relations: [toGenealogyRelation(body.relation)],
        });
      } else if (addMode === "child") {
        const res = await fetch(`/api/v1/trees/${treeId}/child`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            personId: person.id,
            ...(activeSpouseId ? { spouseId: activeSpouseId } : {}),
            person: payload,
          }),
        });
        if (!res.ok) throw new Error();
        const body = (await res.json()) as { child: CreatedPersonPayload; relation: CreatedRelationPayload };
        onAdded({
          persons: [toGenealogyPerson(body.child)],
          relations: [toGenealogyRelation(body.relation)],
        });
      } else if (addMode === "father" || addMode === "mother") {
        const res = await fetch(`/api/v1/trees/${treeId}/parents`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ childId: person.id, person: payload }),
        });
        if (!res.ok) throw new Error();
        const body = (await res.json()) as {
          parent: CreatedPersonPayload;
          relations: CreatedRelationPayload[];
        };
        onAdded({
          persons: [toGenealogyPerson(body.parent)],
          relations: body.relations.map(toGenealogyRelation),
        });
      } else {
        const res = await fetch(`/api/v1/trees/${treeId}/sibling`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ personId: person.id, person: payload }),
        });
        if (!res.ok) throw new Error();
        const body = (await res.json()) as {
          sibling: CreatedPersonPayload;
          relations: CreatedRelationPayload[];
        };
        onAdded({
          persons: [toGenealogyPerson(body.sibling)],
          relations: body.relations.map(toGenealogyRelation),
        });
      }
      onClose();
    } catch {
      setStatus("error");
    }
  }

  const Icon = person.gender === "MALE" ? Mars : person.gender === "FEMALE" ? Venus : User;
  const sexClass =
    person.gender === "MALE"
      ? "person-popup-avatar-male"
      : person.gender === "FEMALE"
        ? "person-popup-avatar-female"
        : "";
  const initials = initialsOf(person);

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal person-popup"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="person-popup"
      >
        {mode !== "detail" && (
          <button
            type="button"
            className="person-popup-close person-popup-close-standalone"
            aria-label={t.trees.genealogyClosePopup}
            data-testid="person-popup-close"
            onClick={onClose}
          >
            <X aria-hidden="true" size={18} />
          </button>
        )}
        {mode === "detail" ? (
          <>
            <div className="person-popup-header">
              <span className={`person-popup-avatar ${sexClass}`}>
                {detail?.photoMediaId ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/v1/media/${detail.photoMediaId}`} alt="" />
                ) : (
                  initials || <Icon aria-hidden="true" size={20} />
                )}
              </span>
              <div className="person-popup-identity">
                <h3 id={titleId} className="card-title person-popup-name">
                  {person.displayForm}
                </h3>
                <p className="person-popup-status" data-testid="person-popup-death">
                  <span className="person-popup-status-dot" aria-hidden="true" />
                  {detail === null ? "" : detail.living ? t.trees.genealogyAlive : t.trees.genealogyDeathLabel}
                </p>
              </div>
              <div className="person-popup-header-actions">
                <button
                  type="button"
                  className={`person-popup-icon-btn${isCenter ? " person-popup-icon-btn-active" : ""}`}
                  onClick={handleSetCenter}
                  disabled={isCenter || centerStatus === "saving"}
                  title={isCenter ? t.persons.isRootPerson : t.persons.setAsRootPerson}
                  aria-label={isCenter ? t.persons.isRootPerson : t.persons.setAsRootPerson}
                  aria-pressed={isCenter}
                  data-testid="person-popup-set-center"
                >
                  <Star aria-hidden="true" size={16} fill={isCenter ? "currentColor" : "none"} />
                </button>
                {onSwitchPivot && !isCenter && (
                  <button
                    type="button"
                    className="person-popup-icon-btn"
                    onClick={() => onSwitchPivot(person.id)}
                    title={messages.genealogyV3.showTreeOf}
                    aria-label={messages.genealogyV3.showTreeOf}
                    data-testid="person-popup-switch-pivot"
                  >
                    <MoveUpRight aria-hidden="true" size={16} />
                  </button>
                )}
                <button
                  type="button"
                  className="person-popup-icon-btn"
                  aria-label={t.trees.genealogyClosePopup}
                  data-testid="person-popup-close"
                  onClick={onClose}
                >
                  <X aria-hidden="true" size={16} />
                </button>
              </div>
            </div>
            {centerStatus === "error" && (
              <p role="alert" className="status-msg status-error person-popup-center-error">
                {t.persons.setAsRootPersonError}
              </p>
            )}

            {(detail?.birth && (detail.birth.date || detail.birth.place)) ||
            (!detail?.living && detail?.death && (detail.death.date || detail.death.place)) ? (
              <div className="person-popup-facts">
                {detail?.birth && (detail.birth.date || detail.birth.place) && (
                  <div className="person-popup-fact" data-testid="person-popup-birth">
                    <span className="person-popup-fact-label">{t.trees.genealogyBirthLabel}</span>
                    <span>
                      {[
                        detail.birth.date ? formatDateRange(detail.birth.date) : null,
                        detail.birth.place,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                )}
                {!detail?.living && detail?.death && (detail.death.date || detail.death.place) && (
                  <div className="person-popup-fact">
                    <span className="person-popup-fact-label">{t.trees.genealogyDeathLabel}</span>
                    <span>
                      {[
                        detail.death.date ? formatDateRange(detail.death.date) : null,
                        detail.death.place,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                )}
              </div>
            ) : null}

            <div className="person-popup-row">
              <Link
                href={`/people/${person.slug}`}
                className="btn btn-primary person-popup-profile"
                data-testid="person-popup-profile-link"
              >
                {t.trees.genealogyViewProfile}
              </Link>
              <Button
                variant="ghost"
                onClick={openEdit}
                disabled={!detail}
                data-testid="person-popup-edit"
              >
                {t.trees.genealogyQuickEdit}
              </Button>
              <AddMenuButton canAddSibling={canAddSibling} onSelect={openAdd} />
            </div>
          </>
        ) : mode === "edit" ? (
          <>
            <h3 id={titleId} className="card-title">
              {t.trees.genealogyQuickEdit}
            </h3>
            <PersonQuickAddForm value={draft} onChange={setDraft} disabled={status === "saving"} />
            <div className="modal-actions">
              <Button variant="ghost" onClick={backToDetail} disabled={status === "saving"}>
                {t.treeNew.cancel}
              </Button>
              <Button
                type="button"
                onClick={submitEdit}
                disabled={status === "saving" || !isPersonQuickAddValueValid(draft)}
              >
                {status === "saving" ? t.treeNew.saving : t.treeNew.save}
              </Button>
            </div>
            {status === "error" && (
              <p role="alert" className="status-msg status-error">
                {t.treeNew.error}
              </p>
            )}
          </>
        ) : (
          <>
            <h3 id={titleId} className="card-title">
              {ADD_LABELS[mode]}
            </h3>
            <PersonQuickAddForm
              value={draft}
              onChange={setDraft}
              disabled={status === "saving"}
              childLabels={mode === "child"}
            />
            <div className="modal-actions">
              <Button variant="ghost" onClick={backToDetail} disabled={status === "saving"}>
                {t.treeNew.cancel}
              </Button>
              <Button
                type="button"
                onClick={() => submitAdd(mode)}
                disabled={status === "saving" || !isPersonQuickAddValueValid(draft)}
              >
                {status === "saving" ? t.treeNew.saving : t.treeNew.save}
              </Button>
            </div>
            {status === "error" && (
              <p role="alert" className="status-msg status-error">
                {t.treeNew.error}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
