"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Clock, CirclePlus } from "lucide-react";
import { messages } from "@/i18n/messages";
import { Card } from "@/features/ui/Card";
import { Button } from "@/features/ui/Button";
import { EVENT_TYPES } from "@/lib/domain/events/event";
import { EVENT_TYPE_LABELS } from "@/lib/domain/events/event-labels";
import { formatDateRange, rangeSortKey, type DateRange } from "@/lib/domain/dates/date";
import { AddEventContentModal, type EventOption } from "@/features/events/AddEventContentModal";
import { AddFactModal, type FactFormPlace, type FactFormPerson } from "@/features/events/AddFactModal";
import { ChronologyChip } from "@/features/events/ChronologyChip";
import { PlaceMatchBadge } from "@/features/places/PlaceMatchBadge";
import { simplifyPlaceName } from "@/lib/domain/places/simplify-name";

export type ChronologyPersonRef = { id: string; slug: string; displayForm: string };

export type ChronologyEvent = {
  /** Identifiant unique de la ligne (peut être composite pour un événement
   * de proche partagé par plusieurs personnes) — sert de clé React, pas
   * d'identifiant à envoyer à l'API. */
  id: string;
  /** Identifiant réel de l'Event en base, utilisé pour y attacher du contenu. */
  eventId: string;
  /** Personne à qui rattacher tout contenu ajouté sur cet événement — la
   * personne consultée pour ses propres événements, le proche concerné pour
   * un événement de la chronologie familiale. */
  subjectId: string;
  type: string;
  /** Nom du fait saisi par l'utilisateur, pour un événement personnalisé
   * (CUSTOM_EVENT) — affiché à la place du libellé générique. */
  title?: string;
  date?: DateRange;
  place?: { id: string; name: string; normalizedName: string | null };
  description?: string;
  /** Présent uniquement pour un événement d'un parent, conjoint(e) ou enfant
   * de la personne (chronologie familiale) — absent pour ses propres
   * événements. */
  relativePerson?: ChronologyPersonRef;
  /** Autres personnes rattachées à ce fait (conjoint(e) d'un mariage,
   * personne associée à un événement personnalisé…), affichées comme
   * « {fait} avec {noms} » et réutilisées pour pré-remplir l'édition. */
  otherParticipants?: ChronologyPersonRef[];
  photos: { id: string; title: string }[];
  documents: { id: string; title: string }[];
  sources: { id: string; label: string }[];
  stories: { id: string; title: string; body: string }[];
};

const DEATH_TYPES = new Set<string>([EVENT_TYPES.DEATH, EVENT_TYPES.BURIAL]);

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

/**
 * Clé de tri d'un événement de la chronologie : un événement sans date est
 * placé juste avant le décès (au lieu d'être relégué en toute fin de liste),
 * sauf s'il s'agit lui-même d'un événement de décès/inhumation sans date,
 * qui reste en dernier.
 */
function chronologySortKey(
  event: Pick<ChronologyEvent, "type" | "date">,
  deathKey: number,
): number {
  if (event.date) return rangeSortKey(event.date) + sameDayPriority(event.type);
  if (DEATH_TYPES.has(event.type)) return Number.MAX_SAFE_INTEGER;
  return deathKey - 0.5;
}

/** Clé de tri du décès : la plus proche date de décès/inhumation connue,
 * ou l'infini si le décès n'a pas de date (ou n'existe pas). */
function deathSortKey(events: Pick<ChronologyEvent, "type" | "date">[]): number {
  return events
    .filter((event) => DEATH_TYPES.has(event.type))
    .reduce(
      (min, event) => Math.min(min, event.date ? rangeSortKey(event.date) : Number.MAX_SAFE_INTEGER),
      Number.MAX_SAFE_INTEGER,
    );
}

/** Libellé d'un fait : son nom personnalisé pour un événement personnalisé
 * (à défaut, le libellé générique du type), suivi de « avec {noms} » si
 * d'autres personnes y sont rattachées (conjoint(e) d'un mariage…). */
function factLabel(event: Pick<ChronologyEvent, "type" | "title" | "otherParticipants">): string {
  const typeLabel =
    event.type === EVENT_TYPES.CUSTOM_EVENT && event.title
      ? event.title
      : (EVENT_TYPE_LABELS[event.type] ?? event.type);
  const withSuffix =
    event.otherParticipants && event.otherParticipants.length > 0
      ? ` ${messages.events.withPersonSuffix.replace(
          "{name}",
          event.otherParticipants.map((p) => p.displayForm).join(", "),
        )}`
      : "";
  return `${typeLabel}${withSuffix}`;
}

/** Nom d'une personne, cliquable vers sa fiche, mis en valeur comme du texte
 * sélectionné pour signaler qu'il s'agit d'un lien vers une autre fiche. */
function PersonNameLink({ person }: { person: ChronologyPersonRef }) {
  return (
    <Link href={`/people/${person.slug}`} className="person-chronology-name-link">
      {person.displayForm}
    </Link>
  );
}

function PersonNameLinks({ persons }: { persons: ChronologyPersonRef[] }) {
  return (
    <>
      {persons.map((person, index) => (
        <span key={person.id}>
          {index > 0 && ", "}
          <PersonNameLink person={person} />
        </span>
      ))}
    </>
  );
}

/** Insère `node` à l'emplacement de « {name} » dans un message i18n. */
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

/** Construit la liste d'événements proposée dans le sélecteur « lié à un
 * événement » des popups d'ajout de contenu, à partir de la même
 * chronologie (propre + proches) que celle affichée sur la fiche. */
export function buildEventOptions(events: ChronologyEvent[]): EventOption[] {
  const deathKey = deathSortKey(events);
  const sorted = [...events].sort(
    (a, b) => chronologySortKey(a, deathKey) - chronologySortKey(b, deathKey),
  );
  return Array.from(
    new Map(
      sorted.map((event) => [
        event.eventId,
        {
          label: `${event.date?.start?.year ?? event.date?.end?.year ?? "?"} · ${factLabel(event)}${
            event.relativePerson
              ? ` ${messages.events.ofPersonSuffix.replace("{name}", event.relativePerson.displayForm)}`
              : ""
          }`,
          subjectId: event.subjectId,
        },
      ]),
    ),
    ([id, { label, subjectId }]) => ({ id, label, subjectId }),
  );
}

export function PersonChronology({
  treeId,
  personId,
  personName,
  events,
  places,
  otherPersons,
  canEdit,
}: {
  treeId: string;
  personId: string;
  personName: string;
  events: ChronologyEvent[];
  places: FactFormPlace[];
  otherPersons: FactFormPerson[];
  canEdit: boolean;
}) {
  const [activeEventId, setActiveEventId] = useState<string | null>(null);
  const [addFactOpen, setAddFactOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<ChronologyEvent | null>(null);
  const [scope, setScope] = useState<"own" | "all">("all");

  // Faits déjà présents pour cette personne (pas ceux de ses proches) — sert
  // à masquer, dans le sélecteur, les faits uniques dans une vie déjà
  // enregistrés (naissance, décès…). En édition, le fait modifié lui-même
  // est exclu de ce calcul : son propre type reste sélectionnable.
  function existingFactTypesExcluding(excludeEventId?: string): string[] {
    return events
      .filter((event) => event.subjectId === personId && event.eventId !== excludeEventId)
      .map((event) => event.type);
  }
  const existingFactTypes = existingFactTypesExcluding();

  const scopedEvents = scope === "own" ? events.filter((event) => event.subjectId === personId) : events;
  const scopedDeathKey = deathSortKey(scopedEvents);
  const sorted = [...scopedEvents].sort(
    (a, b) => chronologySortKey(a, scopedDeathKey) - chronologySortKey(b, scopedDeathKey),
  );

  const eventOptions = buildEventOptions(events);

  return (
    <Card padded data-testid="person-chronology">
      <div className="person-chronology-header">
        <div className="person-chronology-header-text">
          <h3 className="person-summary-card-title">
            <Clock aria-hidden="true" />
            {messages.events.chronologyTitle}
          </h3>
          <p className="person-chronology-subtitle">
            {messages.events.chronologySubtitle.replace("{name}", personName)}
          </p>
        </div>
        {canEdit && (
          <Button variant="accent-soft" type="button" onClick={() => setAddFactOpen(true)}>
            <CirclePlus aria-hidden="true" size={16} />
            {messages.events.addFactAction}
          </Button>
        )}
      </div>
      <div className="chronology-scope-row">
        <label className="chronology-scope-toggle">
          <span className="chronology-scope-toggle-label">
            {scope === "all" ? messages.events.chronologyFilterAll : messages.events.chronologyFilterOwn}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={scope === "all"}
            className="switch"
            onClick={() => setScope(scope === "all" ? "own" : "all")}
          >
            <span className="switch-thumb" aria-hidden="true" />
          </button>
        </label>
      </div>
      <ol className="person-chronology">
        {sorted.map((event) => (
          <ChronologyItem
            key={event.id}
            event={event}
            canEdit={canEdit}
            canEditFact={canEdit && event.subjectId === personId}
            onAddContent={() => setActiveEventId(event.eventId)}
            onEditFact={() => setEditingEvent(event)}
          />
        ))}
      </ol>

      {activeEventId && (
        <AddEventContentModal
          treeId={treeId}
          personId={personId}
          personName={personName}
          events={eventOptions}
          initialEventId={activeEventId}
          onClose={() => setActiveEventId(null)}
        />
      )}

      {addFactOpen && (
        <AddFactModal
          treeId={treeId}
          personId={personId}
          personName={personName}
          places={places}
          otherPersons={otherPersons}
          existingFactTypes={existingFactTypes}
          onClose={() => setAddFactOpen(false)}
        />
      )}

      {editingEvent && (
        <AddFactModal
          treeId={treeId}
          personId={personId}
          personName={personName}
          places={places}
          otherPersons={otherPersons}
          existingFactTypes={existingFactTypesExcluding(editingEvent.eventId)}
          editingEvent={{
            id: editingEvent.eventId,
            type: editingEvent.type,
            title: editingEvent.title,
            date: editingEvent.date,
            place: editingEvent.place,
            description: editingEvent.description,
            partner: editingEvent.otherParticipants?.[0],
            media: [
              ...editingEvent.photos.map((p) => ({ id: p.id, type: "PHOTO", title: p.title })),
              ...editingEvent.documents.map((d) => ({ id: d.id, type: "DOCUMENT", title: d.title })),
            ],
          }}
          onClose={() => setEditingEvent(null)}
        />
      )}
    </Card>
  );
}

function ChronologyItem({
  event,
  canEdit,
  canEditFact,
  onAddContent,
  onEditFact,
}: {
  event: ChronologyEvent;
  canEdit: boolean;
  canEditFact: boolean;
  onAddContent: () => void;
  onEditFact: () => void;
}) {
  const isDeath = DEATH_TYPES.has(event.type);
  const isBirth = event.type === EVENT_TYPES.BIRTH;
  const typeLabel =
    event.type === EVENT_TYPES.CUSTOM_EVENT && event.title
      ? event.title
      : (EVENT_TYPE_LABELS[event.type] ?? event.type);
  const hasContent =
    Boolean(event.place) ||
    event.photos.length > 0 ||
    event.documents.length > 0 ||
    event.sources.length > 0 ||
    event.stories.length > 0;
  const canAddContent = canEdit;

  return (
    <li className="person-chronology-item">
      <span
        className={
          isDeath
            ? "person-chronology-dot person-chronology-dot-death"
            : isBirth
              ? "person-chronology-dot person-chronology-dot-birth"
              : "person-chronology-dot"
        }
        aria-hidden="true"
      />
      <span className="person-chronology-year">
        {event.date ? formatDateRange(event.date) : "—"}
      </span>
      <span className="person-chronology-label">
        {typeLabel}
        {event.otherParticipants && event.otherParticipants.length > 0 && (
          <>
            {" "}
            {withNameNode(
              messages.events.withPersonSuffix,
              <PersonNameLinks persons={event.otherParticipants} />,
            )}
          </>
        )}
        {event.relativePerson && (
          <>
            {" "}
            {withNameNode(
              messages.events.ofPersonSuffix,
              <PersonNameLink person={event.relativePerson} />,
            )}
          </>
        )}
        {canEditFact && (
          <button
            type="button"
            className="person-chronology-edit-link"
            onClick={onEditFact}
            aria-label={messages.events.editFactAction}
            title={messages.events.editFactAction}
          >
            {messages.events.editFactAction}
          </button>
        )}
      </span>

      {(hasContent || canAddContent) && (
        <div className="person-chronology-chips">
          {event.place && (
            <>
              <ChronologyChip
                kind="place"
                id={event.place.id}
                typeLabel={messages.events.contentTypePlace}
                text={simplifyPlaceName(event.place.name)}
                tooltip={event.place.name}
                canEdit={false}
              />
              {event.place.normalizedName && (
                <PlaceMatchBadge placeId={event.place.id} normalizedName={event.place.normalizedName} />
              )}
            </>
          )}
          {event.photos.map((photo) => (
            <ChronologyChip
              key={photo.id}
              kind="photo"
              id={photo.id}
              typeLabel={messages.events.contentTypePhoto}
              text={photo.title}
              href={`/api/v1/media/${photo.id}`}
              canEdit={canEdit}
            />
          ))}
          {event.documents.map((doc) => (
            <ChronologyChip
              key={doc.id}
              kind="document"
              id={doc.id}
              typeLabel={messages.events.contentTypeDocument}
              text={doc.title}
              href={`/api/v1/media/${doc.id}`}
              canEdit={canEdit}
            />
          ))}
          {event.sources.map((source) => (
            <ChronologyChip
              key={source.id}
              kind="source"
              id={source.id}
              typeLabel={messages.events.contentTypeSource}
              text={source.label}
              canEdit={canEdit}
            />
          ))}
          {event.stories.map((story) => (
            <ChronologyChip
              key={story.id}
              kind="story"
              id={story.id}
              typeLabel={messages.events.contentTypeStory}
              text={story.title || EVENT_TYPE_LABELS[event.type]}
              storyTitle={story.title}
              storyBody={story.body}
              canEdit={canEdit}
            />
          ))}
          {canAddContent && (
            <button type="button" className="person-chronology-add-link" onClick={onAddContent}>
              + {messages.events.addContentAction}
            </button>
          )}
        </div>
      )}
    </li>
  );
}
