import Link from "next/link";
import { messages } from "@/i18n/messages";
import { Card } from "@/features/ui/Card";
import { Badge } from "@/features/ui/Badge";

export type TreeListItem = {
  id: string;
  slug: string;
  name: string;
};

export function TreeList({ trees }: { trees: TreeListItem[] }) {
  if (trees.length === 0) {
    return (
      <div className="empty-state" data-testid="empty-trees">
        <p>{messages.trees.empty}</p>
      </div>
    );
  }

  return (
    <ul className="list-clean" data-testid="tree-list">
      {trees.map((tree) => (
        <li key={tree.id}>
          <Link href={`/arbres/${tree.slug}`} className="person-link">
            <Card padded={false} className="list-item">
              <span className="list-item-name">{tree.name}</span>
              <Badge>{messages.trees.badge}</Badge>
            </Card>
          </Link>
        </li>
      ))}
    </ul>
  );
}