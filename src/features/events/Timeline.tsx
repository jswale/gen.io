import { messages } from "@/i18n/messages";
import { Card } from "@/features/ui/Card";
import { Badge } from "@/features/ui/Badge";
import { formatDateRange, rangeSortKey, type DateRange } from "@/lib/domain/dates/date";
import { EVENT_TYPES } from "@/lib/domain/events/event";

export type TimelineEvent = {
  id: string;
  type: string;
  date?: DateRange;
  description?: string;
  place?: { name: string } | null;
};

const TYPE_LABELS: Record<string, string> = {
  [EVENT_TYPES.BIRTH]: messages.events.typeBirth,
  [EVENT_TYPES.DEATH]: messages.events.typeDeath,
  [EVENT_TYPES.MARRIAGE]: messages.events.typeMarriage,
  [EVENT_TYPES.RESIDENCE]: messages.events.typeResidence,
  [EVENT_TYPES.OCCUPATION]: messages.events.typeOccupation,
  [EVENT_TYPES.MILITARY]: messages.events.typeMilitary,
  [EVENT_TYPES.BURIAL]: messages.events.typeBurial,
  [EVENT_TYPES.OTHER]: messages.events.typeOther,
};

export function Timeline({ events }: { events: TimelineEvent[] }) {
  if (events.length === 0) {
    return (
      <div className="empty-state" data-testid="empty-events">
        <p>{messages.events.empty}</p>
      </div>
    );
  }

  const sorted = [...events].sort(
    (a, b) => rangeSortKey(a.date ?? {}) - rangeSortKey(b.date ?? {}),
  );

  return (
    <ol className="timeline" data-testid="timeline">
      {sorted.map((event) => (
        <li key={event.id} className="timeline-item">
          <Card className="timeline-card">
            <div className="timeline-head">
              <Badge>{TYPE_LABELS[event.type] ?? event.type}</Badge>
              <span className="timeline-date">
                {event.date
                  ? formatDateRange(event.date)
                  : messages.events.unknownDate}
              </span>
            </div>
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