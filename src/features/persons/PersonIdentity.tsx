import { messages } from "@/i18n/messages";
import { Card } from "@/features/ui/Card";
import type { Name } from "@/lib/domain/names/name";

export function PersonIdentity({ name }: { name: Name }) {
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
    </Card>
  );
}
