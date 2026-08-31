import { messages } from "@/i18n/messages";
import { Card } from "@/features/ui/Card";
import { Badge } from "@/features/ui/Badge";
import type { Name } from "@/lib/domain/names/name";

export function PersonIdentity({ name, living }: { name: Name; living?: boolean }) {
  return (
    <Card className="identity-card">
      <dl className="identity-grid">
        <div className="identity-row">
          <dt>{messages.persons.displayNameLabel}</dt>
          <dd>{name.displayForm}</dd>
        </div>
        {name.originalForm && (
          <div className="identity-row">
            <dt>{messages.persons.originalNameLabel}</dt>
            <dd>{name.originalForm}</dd>
          </div>
        )}
      </dl>
      {living && (
        <div className="living-badge">
          <Badge>{messages.persons.livingBadge}</Badge>
          <p className="living-hint">{messages.persons.livingHint}</p>
        </div>
      )}
    </Card>
  );
}