// Protection des personnes vivantes (voir plan.md §16).
// Une personne est considérée vivante par défaut ; elle ne cesse de l'être
// que si un événement ou une assertion de décès la documente.

import { EVENT_TYPES } from "@/lib/domain/events/event";
import { ASSERTION_PREDICATES } from "@/lib/domain/sources/source";

export function isLiving(input: {
  eventTypes: string[];
  assertionPredicates: string[];
}): boolean {
  const hasDeath = input.eventTypes.includes(EVENT_TYPES.DEATH);
  const hasDeathAssertion = input.assertionPredicates.includes(
    ASSERTION_PREDICATES.DEATH_DATE,
  );
  return !hasDeath && !hasDeathAssertion;
}