import { messages } from "@/i18n/messages";
import { Card } from "@/features/ui/Card";
import { Badge } from "@/features/ui/Badge";
import { certaintyLabel } from "@/lib/domain/relations/persist";
import type { FamilyUnit } from "@/lib/domain/relations/family";

export function FamilyView({ units }: { units: FamilyUnit[] }) {
  if (units.length === 0) {
    return (
      <div className="empty-state" data-testid="empty-family">
        <p>{messages.relations.noUnions}</p>
      </div>
    );
  }

  return (
    <ul className="family-grid" data-testid="family-view">
      {units.map((unit) => (
        <li key={unit.relationId}>
          <Card className="family-unit">
            <div className="family-spouses">
              {unit.spouses ? (
                <>
                  <span className="list-item-name">{unit.spouses[0].displayForm}</span>
                  <span className="family-bond" aria-hidden="true">
                    &amp;
                  </span>
                  <span className="list-item-name">{unit.spouses[1].displayForm}</span>
                </>
              ) : (
                <span className="list-item-meta">{messages.relations.unionOf}</span>
              )}
              <Badge>
                {messages.relations.certaintyBadge.replace(
                  "{certainty}",
                  certaintyLabel(unit.certainty),
                )}
              </Badge>
            </div>

            {unit.children.length > 0 && (
              <div className="family-section">
                <p className="family-section-label">
                  {messages.relations.childrenLabel}
                </p>
                <ul className="family-list">
                  {unit.children.map((child) => (
                    <li key={child.id}>{child.displayForm}</li>
                  ))}
                </ul>
              </div>
            )}

            {unit.halfSiblings.length > 0 && (
              <div className="family-section">
                <p className="family-section-label">
                  {messages.relations.halfSiblingsLabel}
                </p>
                <ul className="family-list">
                  {unit.halfSiblings.map(({ child }) => (
                    <li key={child.id}>{child.displayForm}</li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        </li>
      ))}
    </ul>
  );
}