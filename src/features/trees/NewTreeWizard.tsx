"use client";

import { useState } from "react";
import Link from "next/link";
import { Mars, User, Venus } from "lucide-react";
import { useMessages } from "@/i18n/locale-context";
import { Button } from "@/features/ui/Button";
import { DateValueField } from "@/features/ui/DateValueField";
import { parseDateText } from "@/lib/domain/dates/date-input";
import { LIFE_STATUSES } from "@/lib/domain/persons/life-status";

type Slot = "root" | "father" | "mother";

type PersonBox = {
  givenNames: string;
  surnameParts: string;
  prefix: string;
  suffix: string;
  gender: string;
  lifeStatus: string;
  birthDate: string;
  birthPlace: string;
  deathDate: string;
  deathPlace: string;
};

type Status = "idle" | "saving" | "success" | "error";

function emptyBox(): PersonBox {
  return {
    givenNames: "",
    surnameParts: "",
    prefix: "",
    suffix: "",
    gender: "UNKNOWN",
    lifeStatus: "UNKNOWN",
    birthDate: "",
    birthPlace: "",
    deathDate: "",
    deathPlace: "",
  };
}

// Icône de gauche d'une boîte : le genre de la personne quand elle est
// renseignée ; sinon le rôle de la boîte (racine neutre, père ♂, mère ♀).
function SlotIcon({
  slot,
  gender,
  done,
}: {
  slot: Slot;
  gender: string;
  done: boolean;
}) {
  const icon =
    done && gender === "MALE"
      ? Mars
      : done && gender === "FEMALE"
        ? Venus
        : slot === "father"
          ? Mars
          : slot === "mother"
            ? Venus
            : User;
  const Icon = icon;
  return (
    <span className="tree-new-box-icon" aria-hidden="true">
      <Icon size={22} strokeWidth={1.75} />
    </span>
  );
}

export function NewTreeWizard() {
  const t = useMessages();
  const [active, setActive] = useState<Slot | null>(null);
  const [tree, setTree] = useState<{ id: string; slug: string } | null>(null);
  const [rootPersonId, setRootPersonId] = useState<string | null>(null);
  const [boxes, setBoxes] = useState<Record<Slot, PersonBox>>({
    root: emptyBox(),
    father: emptyBox(),
    mother: emptyBox(),
  });
  const [boxDone, setBoxDone] = useState<Record<Slot, boolean>>({
    root: false,
    father: false,
    mother: false,
  });
  const [editing, setEditing] = useState<Slot | null>(null);
  const [draft, setDraft] = useState<PersonBox | null>(null);
  const [status, setStatus] = useState<Status>("idle");

  function openPopup(slot: Slot, isEdit: boolean) {
    setEditing(isEdit ? slot : null);
    setDraft(boxes[slot]);
    setActive(slot);
    setStatus("idle");
  }

  function closePopup() {
    setActive(null);
    setDraft(null);
    setStatus("idle");
  }

  function updateField(field: keyof PersonBox, value: string | boolean) {
    setDraft((prev) => (prev ? { ...prev, [field]: value } : prev));
  }

  function buildPayload(box: PersonBox) {
    const birthDate = parseDateText(box.birthDate);
    const deathDate = parseDateText(box.deathDate);
    return {
      name: {
        givenNames: box.givenNames
          .split(/[\s,]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        surnameParts: box.surnameParts
          .split(/[\s,]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        ...(box.prefix.trim() ? { prefix: box.prefix.trim() } : {}),
        ...(box.suffix.trim() ? { suffix: box.suffix.trim() } : {}),
      },
      gender: box.gender,
      ...(birthDate.ok && birthDate.value
        ? { birthDate: { start: birthDate.value } }
        : {}),
      ...(box.birthPlace.trim() ? { birthPlace: box.birthPlace.trim() } : {}),
      // Les données de décès ne sont envoyées que lorsqu'un décès est
      // déclaré dans le formulaire ; l'événement DEATH n'est créé par le
      // domaine que si une date est renseignée.
      ...(box.lifeStatus === "DECEASED"
        ? {
            ...(deathDate.ok && deathDate.value
              ? { deathDate: { start: deathDate.value } }
              : {}),
            ...(box.deathPlace.trim()
              ? { deathPlace: box.deathPlace.trim() }
              : {}),
          }
        : {}),
    };
  }

  async function saveRoot() {
    if (!draft) return;
    setStatus("saving");
    const parents: { father?: ReturnType<typeof buildPayload>; mother?: ReturnType<typeof buildPayload> } = {};
    if (boxDone.father) parents.father = buildPayload(boxes.father);
    if (boxDone.mother) parents.mother = buildPayload(boxes.mother);
    const response = await fetch("/api/v1/trees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rootPerson: buildPayload(draft),
        ...(Object.keys(parents).length > 0 ? { parents } : {}),
      }),
    });
    if (!response.ok) {
      setStatus("error");
      return;
    }
    const body = (await response.json()) as {
      tree: { id: string; slug: string };
      person: { id: string };
    };
    setTree({ id: body.tree.id, slug: body.tree.slug });
    setRootPersonId(body.person.id);
    setBoxes((prev) => ({ ...prev, root: draft }));
    setBoxDone((prev) => ({ ...prev, root: true }));
    setStatus("success");
    setActive(null);
    setDraft(null);
  }

  async function saveParent(slot: "father" | "mother") {
    if (!draft) return;
    setStatus("saving");
    if (!tree || !rootPersonId) {
      setBoxes((prev) => ({ ...prev, [slot]: draft }));
      setBoxDone((prev) => ({ ...prev, [slot]: true }));
      setStatus("success");
      setActive(null);
      setDraft(null);
      return;
    }
    const response = await fetch(`/api/v1/trees/${tree.id}/parents`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        childId: rootPersonId,
        person: buildPayload(draft),
      }),
    });
    if (!response.ok) {
      setStatus("error");
      return;
    }
    await response.json();
    setBoxes((prev) => ({ ...prev, [slot]: draft }));
    setBoxDone((prev) => ({ ...prev, [slot]: true }));
    setStatus("success");
    setActive(null);
    setDraft(null);
  }

  function boxLabel(slot: Slot, box: PersonBox): string {
    if (!boxDone[slot]) {
      if (slot === "root") return t.treeNew.rootEmpty;
      return slot === "father" ? t.treeNew.fatherAdd : t.treeNew.motherAdd;
    }
    const parts = [box.givenNames.trim(), box.surnameParts.trim()].filter(Boolean);
    return parts.join(" ") || (slot === "root" ? t.treeNew.rootTitle : slot === "father" ? t.treeNew.fatherTitle : t.treeNew.motherTitle);
  }

  const activeIsRoot = active === "root";
  const popupTitle = active
    ? editing
      ? active === "root"
        ? t.treeNew.popupEditTitle
        : t.treeNew.popupEditTitle
      : activeIsRoot
        ? t.treeNew.popupRootTitle
        : active === "father"
          ? t.treeNew.popupFatherTitle
          : t.treeNew.popupMotherTitle
    : "";

  return (
    <div className="tree-new-wizard" data-testid="tree-new-wizard">
      <div className="tree-new-plan" data-testid="tree-new-plan">
        <div
          role="button"
          tabIndex={0}
          data-testid="slot-root"
          className="tree-new-box tree-new-box-root tree-new-box-done"
          onClick={() => openPopup("root", boxDone.root)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") openPopup("root", boxDone.root);
          }}
        >
          <SlotIcon slot="root" gender={boxes.root.gender} done={boxDone.root} />
          <span className="tree-new-box-text">
            <span className="tree-new-box-title">{t.treeNew.rootTitle}</span>
            <span className="tree-new-box-name">{boxLabel("root", boxes.root)}</span>
          </span>
        </div>

        <div className="tree-new-connector" aria-hidden="true" />

        <div className="tree-new-children">
          <div
            role="button"
            tabIndex={0}
            data-testid="slot-father"
            className={`tree-new-box tree-new-box-child ${
              boxDone.father ? "tree-new-box-done" : ""
            }`}
            onClick={() => openPopup("father", boxDone.father)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ")
                openPopup("father", boxDone.father);
            }}
          >
            <SlotIcon slot="father" gender={boxes.father.gender} done={boxDone.father} />
            <span className="tree-new-box-text">
              <span className="tree-new-box-title">{t.treeNew.fatherTitle}</span>
              <span className="tree-new-box-name">{boxLabel("father", boxes.father)}</span>
            </span>
          </div>
          <div
            role="button"
            tabIndex={0}
            data-testid="slot-mother"
            className={`tree-new-box tree-new-box-child ${
              boxDone.mother ? "tree-new-box-done" : ""
            }`}
            onClick={() => openPopup("mother", boxDone.mother)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ")
                openPopup("mother", boxDone.mother);
            }}
          >
            <SlotIcon slot="mother" gender={boxes.mother.gender} done={boxDone.mother} />
            <span className="tree-new-box-text">
              <span className="tree-new-box-title">{t.treeNew.motherTitle}</span>
              <span className="tree-new-box-name">{boxLabel("mother", boxes.mother)}</span>
            </span>
          </div>
        </div>
      </div>

      {tree && (
        <p className="tree-new-success" role="status">
          <Link href={`/trees/${tree.slug}`}>{t.treeNew.viewTree}</Link>
        </p>
      )}

      {status !== "idle" && status !== "saving" && status === "error" && (
        <p role="alert" className="status-msg status-error">
          {t.treeNew.error}
        </p>
      )}

      {active && draft && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closePopup();
          }}
        >
          <div className="modal tree-new-modal" role="dialog" aria-modal="true">
            <h3 className="card-title">{popupTitle}</h3>
            <p className="tree-new-required-note" aria-hidden="true">
              <span className="required-mark">*</span> {t.treeNew.requiredHint}
            </p>

            <div className="form-row">
              <div className="field">
                <label className="field-label">
                  {t.persons.givenNamesLabel}{" "}
                  <span className="required-mark" aria-hidden="true">
                    *
                  </span>
                </label>
                <input
                  className="input"
                  data-testid="draft-given"
                  value={draft.givenNames}
                  onChange={(e) => updateField("givenNames", e.target.value)}
                  placeholder={t.persons.givenNamesPlaceholder}
                  required
                />
              </div>
              <div className="field">
                <label className="field-label">
                  {t.persons.surnameLabel}{" "}
                  <span className="required-mark" aria-hidden="true">
                    *
                  </span>
                </label>
                <input
                  className="input"
                  data-testid="draft-surname"
                  value={draft.surnameParts}
                  onChange={(e) => updateField("surnameParts", e.target.value)}
                  placeholder={t.persons.surnamePlaceholder}
                  required
                />
              </div>
            </div>
            <div className="form-row">
              <div className="field">
                <label className="field-label">{t.persons.prefixLabel}</label>
                <input
                  className="input"
                  data-testid="draft-prefix"
                  value={draft.prefix}
                  onChange={(e) => updateField("prefix", e.target.value)}
                  placeholder={t.persons.prefixPlaceholder}
                />
              </div>
              <div className="field">
                <label className="field-label">{t.persons.suffixLabel}</label>
                <input
                  className="input"
                  data-testid="draft-suffix"
                  value={draft.suffix}
                  onChange={(e) => updateField("suffix", e.target.value)}
                  placeholder={t.persons.suffixPlaceholder}
                />
              </div>
            </div>

            <div className="form-row">
              <div className="field">
                <label className="field-label">{t.treeNew.genderLabel}</label>
                <select
                  className="input"
                  data-testid="draft-gender"
                  value={draft.gender}
                  onChange={(e) => updateField("gender", e.target.value)}
                >
                  <option value="UNKNOWN">{t.treeNew.genderUnknown}</option>
                  <option value="MALE">{t.treeNew.genderMale}</option>
                  <option value="FEMALE">{t.treeNew.genderFemale}</option>
                  <option value="NONBINARY">{t.treeNew.genderNonbinary}</option>
                </select>
              </div>

              <div className="field">
                <label className="field-label">{t.treeNew.statusLabel}</label>
                <select
                  className="input"
                  data-testid="draft-status"
                  value={draft.lifeStatus}
                  onChange={(e) => updateField("lifeStatus", e.target.value)}
                >
                  <option value="UNKNOWN">{t.treeNew.statusUnknown}</option>
                  <option value="LIVING">{t.treeNew.statusLiving}</option>
                  <option value="DECEASED">{t.treeNew.statusDeceased}</option>
                </select>
                <p className="field-hint">{t.treeNew.statusHint}</p>
              </div>
            </div>

            <h4 className="tree-new-section">{t.treeNew.birthTitle}</h4>
            <DateValueField
              id="draft-birth-date"
              label={t.events.yearLabel}
              value={draft.birthDate}
              onChange={(v) => updateField("birthDate", v)}
              testId="draft-birth-date"
            />
            <div className="field">
              <label className="field-label">{t.treeNew.placeLabel}</label>
              <input
                className="input"
                data-testid="draft-birth-place"
                value={draft.birthPlace}
                onChange={(e) => updateField("birthPlace", e.target.value)}
              />
            </div>

            {draft.lifeStatus === LIFE_STATUSES.DECEASED && (
              <>
                <h4 className="tree-new-section">{t.treeNew.deathTitle}</h4>
                <DateValueField
                  id="draft-death-date"
                  label={t.events.yearLabel}
                  value={draft.deathDate}
                  onChange={(v) => updateField("deathDate", v)}
                  testId="draft-death-date"
                />
                <div className="field">
                  <label className="field-label">{t.treeNew.placeLabel}</label>
                  <input
                    className="input"
                    data-testid="draft-death-place"
                    value={draft.deathPlace}
                    onChange={(e) => updateField("deathPlace", e.target.value)}
                  />
                </div>
              </>
            )}

            <div className="modal-actions">
              <Button variant="ghost" onClick={closePopup} disabled={status === "saving"}>
                {t.treeNew.cancel}
              </Button>
              <Button
                type="button"
                onClick={() => (activeIsRoot ? saveRoot() : saveParent(active as "father" | "mother"))}
                disabled={
                  status === "saving" ||
                  !draft.givenNames.trim() ||
                  !draft.surnameParts.trim()
                }
              >
                {status === "saving" ? t.treeNew.saving : t.treeNew.save}
              </Button>
            </div>
            {status === "error" && (
              <p role="alert" className="status-msg status-error">
                {t.treeNew.error}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
