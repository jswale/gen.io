"use client";

import { useState, type ReactNode } from "react";
import { messages } from "@/i18n/messages";

export function PersonSummaryTabs({
  overview,
  chronology,
  places,
  sources,
}: {
  overview: ReactNode;
  chronology: ReactNode;
  places: ReactNode;
  sources: ReactNode;
}) {
  const tabs = [
    { id: "overview", label: messages.persons.tabOverview, content: overview },
    { id: "chronology", label: messages.persons.tabChronology, content: chronology },
    { id: "places", label: messages.persons.tabPlaces, content: places },
    { id: "sources", label: messages.persons.tabSources, content: sources },
  ] as const;

  const [activeId, setActiveId] = useState<(typeof tabs)[number]["id"]>("overview");
  const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];

  return (
    <div className="person-summary-tabs">
      <div className="person-summary-tablist" role="tablist" aria-label={messages.persons.tabsLabel}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`person-summary-tab-${tab.id}`}
            aria-selected={tab.id === activeId}
            aria-controls={`person-summary-tabpanel-${tab.id}`}
            className={
              tab.id === activeId
                ? "person-summary-tab person-summary-tab-active"
                : "person-summary-tab"
            }
            onClick={() => setActiveId(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`person-summary-tabpanel-${active.id}`}
        aria-labelledby={`person-summary-tab-${active.id}`}
        className="person-summary-tabpanel"
      >
        {active.content}
      </div>
    </div>
  );
}
