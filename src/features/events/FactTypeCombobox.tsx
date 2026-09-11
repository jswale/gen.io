"use client";

import { useMemo } from "react";
import { messages } from "@/i18n/messages";
import { EVENT_TYPE_LABELS } from "@/lib/domain/events/event-labels";
import {
  FACT_TYPES_COMMON,
  FACT_TYPES_OTHER,
  SINGLE_OCCURRENCE_FACT_TYPES,
} from "@/lib/domain/events/fact-groups";
import { SearchableCombobox } from "@/features/ui/SearchableCombobox";

export function FactTypeCombobox({
  id,
  value,
  onChange,
  existingFactTypes = [],
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  /** Types déjà présents dans la chronologie de la personne — sert à
   * masquer les faits qui ne peuvent survenir qu'une fois dans une vie
   * (naissance, décès…) une fois qu'ils y figurent déjà. */
  existingFactTypes?: string[];
}) {
  const groups = useMemo(() => {
    const existing = new Set(existingFactTypes);
    const isHidden = (type: (typeof FACT_TYPES_COMMON)[number]) =>
      SINGLE_OCCURRENCE_FACT_TYPES.has(type) && existing.has(type);
    return [
      {
        label: messages.events.factTypeGroupCommon,
        options: FACT_TYPES_COMMON.filter((type) => !isHidden(type)).map((type) => ({
          value: type,
          label: EVENT_TYPE_LABELS[type],
        })),
      },
      {
        label: messages.events.factTypeGroupOther,
        options: FACT_TYPES_OTHER.filter((type) => !isHidden(type)).map((type) => ({
          value: type,
          label: EVENT_TYPE_LABELS[type],
        })),
      },
    ];
  }, [existingFactTypes]);

  return (
    <SearchableCombobox
      id={id}
      value={value}
      onChange={onChange}
      groups={groups}
      placeholder={messages.events.factTypeSearchPlaceholder}
      noResultsText={messages.events.factTypeNoResults}
    />
  );
}
