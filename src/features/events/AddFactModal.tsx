"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { TriangleAlert } from "lucide-react";
import { messages } from "@/i18n/messages";
import { TextField } from "@/features/ui/TextField";
import { Button } from "@/features/ui/Button";
import { SearchableCombobox } from "@/features/ui/SearchableCombobox";
import { EVENT_TYPES, type EventType } from "@/lib/domain/events/event";
import { FACT_TYPES_WITH_PARTNER, SINGLE_OCCURRENCE_FACT_TYPES } from "@/lib/domain/events/fact-groups";
import { FactTypeCombobox } from "@/features/events/FactTypeCombobox";
import { DateValueField } from "@/features/ui/DateValueField";
import { parseDateText, formatDateValueForInput } from "@/lib/domain/dates/date-input";
import type { DateRange } from "@/lib/domain/dates/date";

type Status = "idle" | "error";

export type FactFormPlace = { id: string; name: string };
export type FactFormPerson = { id: string; displayForm: string };

export type EditingFactMedia = { id: string; type: string; title: string };

export type EditingFactEvent = {
  id: string;
  type: string;
  title?: string;
  date?: DateRange;
  place?: { id: string; name: string };
  description?: string;
  partner?: { id: string; displayForm: string };
  media?: EditingFactMedia[];
};

/** Alias historique de `parseDateText` (voir `date-input.ts`, extrait de ce
 * fichier pour être réutilisé par les autres formulaires de date de l'app). */
export const parseFactDate = parseDateText;

export function AddFactModal({
  treeId,
  personId,
  personName,
  places,
  otherPersons,
  existingFactTypes,
  editingEvent,
  onClose,
}: {
  treeId: string;
  personId: string;
  personName: string;
  places: FactFormPlace[];
  otherPersons: FactFormPerson[];
  /** Types déjà présents dans la chronologie de la personne — les faits
   * uniques dans une vie (naissance, décès…) déjà enregistrés ne sont plus
   * proposés dans le sélecteur. */
  existingFactTypes: string[];
  /** Présent en mode édition : le fait est alors modifié (PATCH) plutôt que
   * créé, et le formulaire est pré-rempli avec ses valeurs actuelles. */
  editingEvent?: EditingFactEvent;
  onClose: () => void;
}) {
  const isEditing = editingEvent !== undefined;
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [type, setType] = useState<string>(() => {
    if (editingEvent) return editingEvent.type;
    const existing = new Set(existingFactTypes);
    const isTaken = (candidate: EventType) => SINGLE_OCCURRENCE_FACT_TYPES.has(candidate) && existing.has(candidate);
    if (!isTaken(EVENT_TYPES.BIRTH)) return EVENT_TYPES.BIRTH;
    if (!isTaken(EVENT_TYPES.DEATH)) return EVENT_TYPES.DEATH;
    return EVENT_TYPES.MARRIAGE;
  });
  const [partnerId, setPartnerId] = useState(() => editingEvent?.partner?.id ?? "");
  const [creatingPartner, setCreatingPartner] = useState(false);
  const [newPartnerGivenNames, setNewPartnerGivenNames] = useState("");
  const [newPartnerSurname, setNewPartnerSurname] = useState("");
  const [customTitle, setCustomTitle] = useState(() => editingEvent?.title ?? "");
  const [dateText, setDateText] = useState(() =>
    formatDateValueForInput(editingEvent?.date?.start ?? editingEvent?.date?.end),
  );
  const [placeName, setPlaceName] = useState(() => editingEvent?.place?.name ?? "");
  const [description, setDescription] = useState(() => editingEvent?.description ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [submitting, setSubmitting] = useState(false);
  const [existingMedia, setExistingMedia] = useState<EditingFactMedia[]>(() => editingEvent?.media ?? []);
  const [removingMediaId, setRemovingMediaId] = useState<string | null>(null);

  async function handleRemoveMedia(mediaId: string) {
    setRemovingMediaId(mediaId);
    const response = await fetch(`/api/v1/media/${mediaId}`, { method: "DELETE" });
    if (response.ok) {
      setExistingMedia((items) => items.filter((item) => item.id !== mediaId));
      router.refresh();
    } else {
      setStatus("error");
    }
    setRemovingMediaId(null);
  }

  const [confirmingDeleteFact, setConfirmingDeleteFact] = useState(false);
  const [deletingFact, setDeletingFact] = useState(false);

  async function handleDeleteFact() {
    if (!editingEvent) return;
    setDeletingFact(true);
    const response = await fetch(`/api/v1/events/${editingEvent.id}`, { method: "DELETE" });
    if (response.ok) {
      router.refresh();
      onClose();
    } else {
      setStatus("error");
      setDeletingFact(false);
    }
  }

  const dateResult = parseFactDate(dateText);
  const isCustomEvent = type === EVENT_TYPES.CUSTOM_EVENT;
  const canSubmit = dateResult.ok && !submitting && (!isCustomEvent || customTitle.trim() !== "");
  const needsPartner = FACT_TYPES_WITH_PARTNER.has(type as EventType);
  // Un événement personnalisé peut aussi impliquer une personne, mais sans
  // le sens « conjoint(e) » d'un fait de couple — juste une personne associée,
  // facultative.
  const showPersonField = needsPartner || isCustomEvent;
  const personRole = needsPartner ? "SPOUSE" : "OTHER";
  const personFieldLabel = needsPartner
    ? messages.events.factPartnerLabel
    : messages.events.factOptionalPersonLabel;
  const partnerGroups = useMemo(
    () => [
      {
        options: otherPersons.map((person) => ({ value: person.id, label: person.displayForm })),
      },
    ],
    [otherPersons],
  );

  async function handleSubmit(formEvent: React.FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!dateResult.ok) return;
    setSubmitting(true);
    setStatus("idle");

    try {
      let resolvedPartnerId = partnerId;
      const trimmedGivenNames = newPartnerGivenNames.trim();
      const trimmedSurname = newPartnerSurname.trim();
      if (showPersonField && creatingPartner && (trimmedGivenNames !== "" || trimmedSurname !== "")) {
        // La personne n'est créée qu'ici, à la validation du fait — jamais à
        // la frappe — pour ne pas laisser de personne isolée dans l'arbre si
        // la fenêtre est annulée.
        const personResponse = await fetch("/api/v1/persons", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            treeId,
            name: {
              givenNames: trimmedGivenNames ? trimmedGivenNames.split(/\s+/).filter(Boolean) : [],
              surnameParts: trimmedSurname ? [trimmedSurname] : [],
            },
          }),
        });
        if (!personResponse.ok) throw new Error("person");
        const personData = await personResponse.json();
        resolvedPartnerId = personData.person.id;
      }

      let placeId: string | undefined;
      const trimmedPlace = placeName.trim();
      if (trimmedPlace !== "") {
        const existing = places.find(
          (p) => p.name.toLowerCase() === trimmedPlace.toLowerCase(),
        );
        if (existing) {
          placeId = existing.id;
        } else {
          const placeResponse = await fetch("/api/v1/places", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ treeId, name: trimmedPlace, type: "OTHER" }),
          });
          if (!placeResponse.ok) throw new Error("place");
          const placeData = await placeResponse.json();
          placeId = placeData.place.id;
        }
      }

      const dateValue = dateResult.value ?? undefined;

      const participants =
        showPersonField && resolvedPartnerId
          ? [{ personId: resolvedPartnerId, role: personRole }]
          : [];

      const eventResponse = isEditing
        ? await fetch(`/api/v1/events/${editingEvent.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              type,
              title: isCustomEvent ? customTitle.trim() : null,
              date: dateValue ? { start: dateValue } : null,
              placeId: placeId ?? null,
              description: description.trim() || null,
              // Toujours envoyé (même vide) en édition : représente l'état
              // complet du formulaire, contrairement à la création où
              // l'absence de clé signifie « rien à ajouter ».
              participants,
            }),
          })
        : await fetch("/api/v1/events", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              treeId,
              personId,
              type,
              ...(isCustomEvent ? { title: customTitle.trim() } : {}),
              ...(dateValue ? { date: { start: dateValue } } : {}),
              ...(placeId ? { placeId } : {}),
              ...(description.trim() ? { description: description.trim() } : {}),
              ...(participants.length > 0 ? { participants } : {}),
            }),
          });
      if (!eventResponse.ok) throw new Error("event");
      const eventData = await eventResponse.json();
      const eventId = editingEvent?.id ?? eventData.event.id;

      if (file) {
        const form = new FormData();
        form.set("treeId", treeId);
        form.set("eventId", eventId);
        form.set("personId", personId);
        form.set("file", file);
        const mediaResponse = await fetch("/api/v1/media", { method: "POST", body: form });
        if (!mediaResponse.ok) throw new Error("media");
      }

      router.refresh();
      onClose();
    } catch {
      setStatus("error");
      setSubmitting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(mouseEvent) => {
        if (mouseEvent.target === mouseEvent.currentTarget) onClose();
      }}
    >
      <div className="modal modal-lg" role="dialog" aria-modal="true" data-testid="add-fact-modal">
        <h3 className="event-content-modal-title">
          {isEditing ? messages.events.editFactModalTitle : messages.events.addFactModalTitle}
        </h3>
        <p className="event-content-modal-subtitle">
          {(isEditing ? messages.events.editFactModalSubtitle : messages.events.addFactModalSubtitle).replace(
            "{name}",
            personName,
          )}
        </p>

        <form onSubmit={handleSubmit} className="event-content-form">
          <div className="field">
            <label className="field-label" htmlFor="fact-type">
              {messages.events.factTypeLabel}
            </label>
            <FactTypeCombobox
              id="fact-type"
              value={type}
              existingFactTypes={existingFactTypes}
              onChange={(nextType) => {
                setType(nextType);
                if (
                  !FACT_TYPES_WITH_PARTNER.has(nextType as EventType) &&
                  nextType !== EVENT_TYPES.CUSTOM_EVENT
                ) {
                  setPartnerId("");
                  setCreatingPartner(false);
                  setNewPartnerGivenNames("");
                  setNewPartnerSurname("");
                }
                if (nextType !== EVENT_TYPES.CUSTOM_EVENT) {
                  setCustomTitle("");
                }
              }}
            />
          </div>

          {isCustomEvent && (
            <TextField
              label={messages.events.customTitleLabel}
              value={customTitle}
              onChange={(inputEvent) => setCustomTitle(inputEvent.target.value)}
              placeholder={messages.events.customTitlePlaceholder}
            />
          )}

          {showPersonField && (
            <div className="field">
              <label className="field-label" htmlFor="fact-partner">
                {personFieldLabel}
              </label>
              {creatingPartner ? (
                <div className="fact-partner-new">
                  <div className="fact-form-row">
                    <TextField
                      label={messages.persons.givenNamesLabel}
                      value={newPartnerGivenNames}
                      onChange={(inputEvent) => setNewPartnerGivenNames(inputEvent.target.value)}
                      placeholder={messages.persons.givenNamesPlaceholder}
                    />
                    <TextField
                      label={messages.persons.surnameLabel}
                      value={newPartnerSurname}
                      onChange={(inputEvent) => setNewPartnerSurname(inputEvent.target.value)}
                      placeholder={messages.persons.surnamePlaceholder}
                    />
                  </div>
                  <button
                    type="button"
                    className="person-chronology-add-link"
                    onClick={() => {
                      setCreatingPartner(false);
                      setNewPartnerGivenNames("");
                      setNewPartnerSurname("");
                    }}
                  >
                    {messages.events.factPartnerUseExisting}
                  </button>
                </div>
              ) : (
                <div className="fact-partner-row">
                  <SearchableCombobox
                    id="fact-partner"
                    value={partnerId}
                    onChange={setPartnerId}
                    groups={partnerGroups}
                    placeholder={messages.events.factPartnerNone}
                    noResultsText={messages.events.factPartnerNoResults}
                  />
                  <button
                    type="button"
                    className="fact-partner-create-button"
                    onClick={() => {
                      setPartnerId("");
                      setCreatingPartner(true);
                    }}
                    aria-label={messages.events.factPartnerCreateAction}
                    title={messages.events.factPartnerCreateAction}
                  >
                    +
                  </button>
                </div>
              )}
            </div>
          )}

          <DateValueField
            id="fact-date"
            label={messages.events.dateLabel}
            value={dateText}
            onChange={setDateText}
          />

          <TextField
            label={messages.events.placeLabel}
            value={placeName}
            onChange={(inputEvent) => setPlaceName(inputEvent.target.value)}
            placeholder={messages.events.factPlacePlaceholder}
          />

          <div className="field">
            <label className="field-label" htmlFor="fact-description">
              {messages.events.descriptionLabel}
            </label>
            <textarea
              id="fact-description"
              className="input"
              rows={3}
              value={description}
              onChange={(textareaEvent) => setDescription(textareaEvent.target.value)}
              placeholder={messages.events.factDescriptionPlaceholder}
            />
          </div>

          {existingMedia.length > 0 && (
            <div className="field">
              <label className="field-label">{messages.events.existingMediaLabel}</label>
              <div className="fact-existing-media-grid">
                {existingMedia.map((item) => (
                  <div key={item.id} className="fact-existing-media-item">
                    {item.type === "PHOTO" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/api/v1/media/${item.id}`} alt={item.title} />
                    ) : (
                      <span className="fact-existing-media-file">{item.title}</span>
                    )}
                    <button
                      type="button"
                      className="fact-existing-media-remove"
                      aria-label={messages.events.deleteContentSubmit}
                      title={messages.events.deleteContentSubmit}
                      onClick={() => handleRemoveMedia(item.id)}
                      disabled={removingMediaId === item.id}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="field">
            <label className="field-label">{messages.events.mediaLabel}</label>
            <input
              ref={fileInputRef}
              type="file"
              hidden
              onChange={(inputEvent) => setFile(inputEvent.target.files?.[0] ?? null)}
            />
            <div
              className={dragActive ? "content-dropzone content-dropzone-active" : "content-dropzone"}
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(keyEvent) => {
                if (keyEvent.key === "Enter" || keyEvent.key === " ") fileInputRef.current?.click();
              }}
              onDragOver={(dragEvent) => {
                dragEvent.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(dropEvent) => {
                dropEvent.preventDefault();
                setDragActive(false);
                const dropped = dropEvent.dataTransfer.files?.[0];
                if (dropped) setFile(dropped);
              }}
            >
              {file ? file.name : messages.events.dropzoneLabel}
            </div>
          </div>

          {status === "error" && (
            <p role="alert" className="status-msg status-error">
              {messages.events.error}
            </p>
          )}

          {confirmingDeleteFact && (
            <div role="alert" className="fact-delete-toast">
              <TriangleAlert aria-hidden="true" size={18} />
              <p>{messages.events.deleteFactConfirm}</p>
            </div>
          )}

          <div className="modal-actions">
            {isEditing && !confirmingDeleteFact && (
              <Button
                type="button"
                variant="danger-soft"
                className="fact-delete-button"
                onClick={() => setConfirmingDeleteFact(true)}
              >
                {messages.events.deleteFactAction}
              </Button>
            )}
            {confirmingDeleteFact ? (
              <>
                <Button type="button" variant="ghost" onClick={() => setConfirmingDeleteFact(false)}>
                  {messages.events.cancel}
                </Button>
                <Button type="button" variant="danger" onClick={handleDeleteFact} disabled={deletingFact}>
                  {messages.events.deleteContentSubmit}
                </Button>
              </>
            ) : (
              <>
                <Button type="button" variant="ghost" onClick={onClose}>
                  {messages.events.cancel}
                </Button>
                <Button type="submit" disabled={!canSubmit}>
                  {isEditing ? messages.events.saveContentSubmit : messages.events.submit}
                </Button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
