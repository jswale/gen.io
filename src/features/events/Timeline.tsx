import { messages } from "@/i18n/messages";
import { Card } from "@/features/ui/Card";
import { Badge } from "@/features/ui/Badge";
import { EmptyState } from "@/features/ui/EmptyState";
import { formatDateRange, rangeSortKey, type DateRange } from "@/lib/domain/dates/date";
import { EVENT_TYPE_LABELS } from "@/lib/domain/events/event-labels";

export type TimelineEvent = {
  id: string;
  type: string;
  date?: DateRange;
  description?: string;
  place?: { name: string } | null;
  /** Personnes concernées — affiché uniquement pour une chronologie
   * multi-personnes (arbre entier) ; omis sur la chronologie d'une seule
   * personne, où ce serait redondant. */
  participants?: string[];
};

export function Timeline({
  events,
  variant = "card",
  emptyTitle,
  emptySubtitle,
}: {
  events: TimelineEvent[];
  /** "card" : présentation détaillée (badge + carte), utilisée sur la fiche
   * d'une personne. "plain" : présentation éditoriale (date en évidence,
   * ligne de texte), pour la chronologie de l'arbre entier. */
  variant?: "card" | "plain";
  emptyTitle?: string;
  emptySubtitle?: string;
}) {
  if (events.length === 0) {
    return (
      <EmptyState
        testId="empty-events"
        title={emptyTitle ?? messages.events.empty}
        subtitle={emptySubtitle}
      />
    );
  }

  const sorted = [...events].sort(
    (a, b) => rangeSortKey(a.date ?? {}) - rangeSortKey(b.date ?? {}),
  );

  if (variant === "plain") {
    return (
      <ol className="timeline timeline-plain" data-testid="timeline">
        {sorted.map((event) => (
          <li key={event.id} className="timeline-item">
            <div className="timeline-plain-date">
              {event.date ? formatDateRange(event.date) : messages.events.unknownDate}
            </div>
            <div className="timeline-plain-text">
              <strong>{EVENT_TYPE_LABELS[event.type] ?? event.type}</strong>
              {event.participants && event.participants.length > 0
                ? ` · ${event.participants.join(", ")}`
                : ""}
            </div>
            {event.place && <div className="timeline-plain-meta">{event.place.name}</div>}
            {event.description && (
              <div className="timeline-plain-meta">{event.description}</div>
            )}
          </li>
        ))}
      </ol>
    );
  }

  return (
    <ol className="timeline" data-testid="timeline">
      {sorted.map((event) => (
        <li key={event.id} className="timeline-item">
          <Card className="timeline-card">
            <div className="timeline-head">
              <Badge>{EVENT_TYPE_LABELS[event.type] ?? event.type}</Badge>
              <span className="timeline-date">
                {event.date
                  ? formatDateRange(event.date)
                  : messages.events.unknownDate}
              </span>
            </div>
            {event.participants && event.participants.length > 0 && (
              <p className="timeline-meta">{event.participants.join(", ")}</p>
            )}
            {event.place && (
              <p className="timeline-meta">{event.place.name}</p>
            )}
            {event.description && (
              <p className="timeline-desc">{event.description}</p>
            )}
          </Card>
        </li>
      ))}
    </ol>
  );
}