import { messages } from "@/i18n/messages";
import { Badge } from "@/features/ui/Badge";
import {
  ASSERTION_CONFIDENCE,
  ASSERTION_PREDICATES,
  confidenceLabel,
} from "@/lib/domain/sources/source";

export type AssertionView = {
  id: string;
  predicate: string;
  value: string;
  confidence: string;
  notes?: string;
  source: { id: string; title: string };
  citation?: { id: string; location: string } | null;
};

const PREDICATE_LABELS: Record<string, string> = {
  [ASSERTION_PREDICATES.BIRTH_DATE]: messages.sources.predicateBirthDate,
  [ASSERTION_PREDICATES.BIRTH_PLACE]: messages.sources.predicateBirthPlace,
  [ASSERTION_PREDICATES.DEATH_DATE]: messages.sources.predicateDeathDate,
  [ASSERTION_PREDICATES.DEATH_PLACE]: messages.sources.predicateDeathPlace,
  [ASSERTION_PREDICATES.MARRIAGE_DATE]: messages.sources.predicateMarriageDate,
  [ASSERTION_PREDICATES.OCCUPATION]: messages.sources.predicateOccupation,
  [ASSERTION_PREDICATES.RESIDENCE]: messages.sources.predicateResidence,
  [ASSERTION_PREDICATES.NAME]: messages.sources.predicateName,
  [ASSERTION_PREDICATES.OTHER]: messages.sources.predicateOther,
};

function confidenceVariant(confidence: string): string {
  if (confidence === ASSERTION_CONFIDENCE.LOW) return "badge-danger";
  if (confidence === ASSERTION_CONFIDENCE.HIGH) return "badge-success";
  if (confidence === ASSERTION_CONFIDENCE.UNKNOWN) return "";
  return "badge-accent";
}

export function AssertionList({
  assertions,
  subjectName,
}: {
  assertions: AssertionView[];
  /** Nom affiché de la personne sur sa fiche — une assertion « Nom » qui se
   * contente de le répéter (citation posée au niveau de la personne à
   * l'import GEDCOM, sans fait précis) n'affiche alors pas sa valeur,
   * forcément identique : seule une valeur différente (contradiction entre
   * sources) reste montrée. */
  subjectName?: string;
}) {
  if (assertions.length === 0) {
    return (
      <div className="empty-state" data-testid="empty-assertions">
        <p>{messages.sources.assertionsEmpty}</p>
      </div>
    );
  }

  // Groupement par prédicat, en conservant toutes les versions (contradictions).
  const groups = new Map<string, AssertionView[]>();
  for (const assertion of assertions) {
    const list = groups.get(assertion.predicate) ?? [];
    list.push(assertion);
    groups.set(assertion.predicate, list);
  }

  return (
    <div data-testid="assertion-list">
      {[...groups.entries()].map(([predicate, items]) => {
        const hasContradiction = new Set(items.map((i) => i.value)).size > 1;
        return (
          <div key={predicate} className="assertion-group">
            <div className="assertion-group-head">
              <span className="assertion-predicate">
                {PREDICATE_LABELS[predicate] ?? predicate}
              </span>
              {hasContradiction && (
                <Badge>{messages.sources.contradictionLabel}</Badge>
              )}
            </div>

            {hasContradiction && (
              <p className="assertion-hint">{messages.sources.contradictionHint}</p>
            )}

            <ul className="assertion-items">
              {items.map((assertion) => {
                const isRedundantName =
                  assertion.predicate === ASSERTION_PREDICATES.NAME &&
                  assertion.value === subjectName;
                return (
                  <li key={assertion.id} className="assertion-item">
                    {!isRedundantName && (
                      <div className="assertion-value">{assertion.value}</div>
                    )}
                    <div className="assertion-meta">
                      <Badge className={confidenceVariant(assertion.confidence)}>
                        {confidenceLabel(
                          assertion.confidence as keyof typeof ASSERTION_CONFIDENCE,
                        )}
                      </Badge>
                      <span className="assertion-source">
                        {assertion.source.title}
                      </span>
                      {assertion.citation && (
                        <span className="assertion-citation">
                          {messages.sources.citationLocation} :{" "}
                          {assertion.citation.location}
                        </span>
                      )}
                    </div>
                    {assertion.notes && (
                      <p className="assertion-notes">{assertion.notes}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}