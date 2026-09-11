import { messages } from "@/i18n/messages";
import { Card } from "@/features/ui/Card";
import { Badge } from "@/features/ui/Badge";
import { EmptyState } from "@/features/ui/EmptyState";
import { SOURCE_TYPES } from "@/lib/domain/sources/source";

export type SourceListItem = {
  id: string;
  title: string;
  type: string;
  reference?: string;
  repository?: string;
  assertionCount: number;
};

const TYPE_LABELS: Record<string, string> = {
  [SOURCE_TYPES.REGISTRY]: messages.sources.typeRegistry,
  [SOURCE_TYPES.DOCUMENT]: messages.sources.typeDocument,
  [SOURCE_TYPES.BOOK]: messages.sources.typeBook,
  [SOURCE_TYPES.NEWSPAPER]: messages.sources.typeNewspaper,
  [SOURCE_TYPES.LETTER]: messages.sources.typeLetter,
  [SOURCE_TYPES.PHOTO]: messages.sources.typePhoto,
  [SOURCE_TYPES.WEBSITE]: messages.sources.typeWebsite,
  [SOURCE_TYPES.ORAL]: messages.sources.typeOral,
  [SOURCE_TYPES.OTHER]: messages.sources.typeOther,
};

export function SourceList({ sources }: { sources: SourceListItem[] }) {
  if (sources.length === 0) {
    return (
      <EmptyState
        testId="empty-sources"
        title={messages.sources.sourceEmpty}
        subtitle={messages.sources.sourceEmptySubtitle}
      />
    );
  }

  return (
    <ul className="list-clean" data-testid="source-list">
      {sources.map((source) => (
        <li key={source.id}>
          <Card padded={false} className="list-item">
            <div className="source-list-main">
              <span className="list-item-name">{source.title}</span>
              <span className="list-item-meta">
                {TYPE_LABELS[source.type] ?? source.type}
                {source.reference ? ` · ${source.reference}` : ""}
                {source.repository ? ` · ${source.repository}` : ""}
              </span>
            </div>
            <Badge>
              {source.assertionCount}{" "}
              {source.assertionCount > 1 ? "assertions" : "assertion"}
            </Badge>
          </Card>
        </li>
      ))}
    </ul>
  );
}