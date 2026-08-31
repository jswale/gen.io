import Link from "next/link";
import { messages } from "@/i18n/messages";
import { Card } from "@/features/ui/Card";
import { Badge } from "@/features/ui/Badge";

export type PersonListItem = {
  id: string;
  slug: string;
  displayForm: string;
  originalForm?: string;
};

export function PersonList({ persons }: { persons: PersonListItem[] }) {
  if (persons.length === 0) {
    return (
      <div className="empty-state" data-testid="empty-persons">
        <p>{messages.trees.personsEmpty}</p>
      </div>
    );
  }

  return (
    <ul className="list-clean" data-testid="person-list">
      {persons.map((person) => (
        <li key={person.id}>
          <Link
            href={`/personnes/${person.slug}`}
            className="person-link"
          >
            <Card padded={false} className="list-item">
              <span className="list-item-name">{person.displayForm}</span>
              {person.originalForm &&
                person.originalForm !== person.displayForm && (
                  <Badge>{person.originalForm}</Badge>
                )}
            </Card>
          </Link>
        </li>
      ))}
    </ul>
  );
}