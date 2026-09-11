"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { messages } from "@/i18n/messages";
import { Button } from "@/features/ui/Button";
import { EmptyState } from "@/features/ui/EmptyState";

type PersonRow = {
  id: string;
  slug: string;
  name: { displayForm: string; originalForm?: string };
  birthYear?: number;
  deathYear?: number;
  generation: number | null;
};

type View = "grid" | "list";

/** Teinte pastel déterministe par personne (avatar), dérivée de son id —
 * même principe que les couvertures de la liste des arbres. */
function hueFromId(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return hash % 360;
}

function initialsOf(displayForm: string): string {
  const parts = displayForm.trim().split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function yearsOf(person: PersonRow): string | null {
  if (person.birthYear === undefined && person.deathYear === undefined) return null;
  const birth = person.birthYear !== undefined ? String(person.birthYear) : "?";
  const death = person.deathYear !== undefined ? String(person.deathYear) : "?";
  return `${birth} – ${death}`;
}

export function PaginatedPersonList({
  treeId,
  refreshKey,
  totalCount,
}: {
  treeId: string;
  refreshKey: number;
  totalCount: number;
}) {
  const [persons, setPersons] = useState<PersonRow[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [view, setView] = useState<View>("grid");

  useEffect(() => {
    load(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [treeId, refreshKey]);

  async function load(cursor: string | null) {
    setLoading(true);
    const url = `/api/v1/trees/${treeId}/persons?take=50${
      cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""
    }`;
    const response = await fetch(url);
    if (!response.ok) {
      setLoading(false);
      return;
    }
    const body = (await response.json()) as {
      persons: PersonRow[];
      nextCursor: string | null;
      hasMore: boolean;
    };
    setPersons((prev) => (cursor ? [...prev, ...body.persons] : body.persons));
    setNextCursor(body.nextCursor);
    setHasMore(body.hasMore);
    setLoading(false);
  }

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return persons;
    return persons.filter((person) =>
      person.name.displayForm.toLowerCase().includes(query),
    );
  }, [persons, search]);

  const viewToggle = (
    <div className="view-toggle" role="group" aria-label={messages.persons.viewGrid}>
      <button
        type="button"
        className={view === "grid" ? "view-toggle-btn view-toggle-active" : "view-toggle-btn"}
        aria-pressed={view === "grid"}
        onClick={() => setView("grid")}
      >
        {messages.persons.viewGrid}
      </button>
      <button
        type="button"
        className={view === "list" ? "view-toggle-btn view-toggle-active" : "view-toggle-btn"}
        aria-pressed={view === "list"}
        onClick={() => setView("list")}
      >
        {messages.persons.viewList}
      </button>
    </div>
  );

  if (!loading && persons.length === 0) {
    return (
      <>
        <div className="person-list-head">
          <div>
            <h2 className="section-title tree-tab-title">{messages.trees.personsTitle}</h2>
            <p className="person-list-count">
              {messages.persons.countInTree.replace("{count}", String(totalCount))}
            </p>
          </div>
          {viewToggle}
        </div>
        <EmptyState
          testId="empty-persons"
          title={messages.persons.emptyTreeTitle}
          subtitle={messages.persons.emptyTreeSubtitle}
        />
      </>
    );
  }

  return (
    <>
      <div className="person-list-head">
        <div>
          <h2 className="section-title tree-tab-title">{messages.trees.personsTitle}</h2>
          <p className="person-list-count">
            {messages.persons.countInTree.replace("{count}", String(totalCount))}
          </p>
        </div>
        {viewToggle}
      </div>

      <div className="person-list-toolbar">
        <input
          type="search"
          className="input person-search"
          placeholder={messages.persons.searchPlaceholder}
          aria-label={messages.persons.searchPlaceholder}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      <p className="list-item-meta" data-testid="person-count">
        {messages.pagination.showing.replace("{count}", String(filtered.length))}
      </p>

      {filtered.length === 0 ? (
        <div className="empty-state" data-testid="no-search-results">
          <p>{messages.persons.searchEmpty}</p>
        </div>
      ) : view === "grid" ? (
        <ul className="person-grid" data-testid="person-list">
          {filtered.map((person) => {
            const years = yearsOf(person);
            const deceased = person.deathYear !== undefined;
            const hue = hueFromId(person.id);
            return (
              <li key={person.id}>
                <Link href={`/people/${person.slug}`} className="person-card">
                  <span className="person-card-head">
                    <span
                      className="person-card-avatar"
                      style={{ background: `oklch(0.52 0.1 ${hue})` }}
                      aria-hidden="true"
                    >
                      {initialsOf(person.name.displayForm)}
                    </span>
                    <span className="person-card-heading">
                      <span className="person-card-name">{person.name.displayForm}</span>
                      {years && <span className="person-card-years">{years}</span>}
                    </span>
                  </span>
                  <span className="person-card-footer">
                    {typeof person.generation === "number" && (
                      <span className="person-card-generation">
                        {messages.persons.generationBadge.replace(
                          "{count}",
                          String(person.generation),
                        )}
                      </span>
                    )}
                    <span
                      className={
                        deceased
                          ? "person-card-status person-card-status-deceased"
                          : "person-card-status"
                      }
                    >
                      <span className="person-card-status-dot" aria-hidden="true" />
                      {deceased ? messages.treeNew.statusDeceased : messages.treeNew.statusLiving}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="person-table" data-testid="person-list">
          {filtered.map((person) => {
            const years = yearsOf(person);
            const deceased = person.deathYear !== undefined;
            const hue = hueFromId(person.id);
            return (
              <li key={person.id}>
                <Link href={`/people/${person.slug}`} className="person-row">
                  <span
                    className="person-row-avatar"
                    style={{ background: `oklch(0.52 0.1 ${hue})` }}
                    aria-hidden="true"
                  >
                    {initialsOf(person.name.displayForm)}
                  </span>
                  <span className="person-row-main">
                    <span className="person-row-name">{person.name.displayForm}</span>
                    {years && <span className="person-row-years">{years}</span>}
                  </span>
                  {typeof person.generation === "number" && (
                    <span className="person-card-generation">
                      {messages.persons.generationBadge.replace(
                        "{count}",
                        String(person.generation),
                      )}
                    </span>
                  )}
                  <span
                    className={
                      deceased
                        ? "person-card-status person-card-status-deceased"
                        : "person-card-status"
                    }
                  >
                    <span className="person-card-status-dot" aria-hidden="true" />
                    {deceased ? messages.treeNew.statusDeceased : messages.treeNew.statusLiving}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {hasMore && (
        <Button
          variant="ghost"
          onClick={() => load(nextCursor)}
          disabled={loading}
          data-testid="load-more"
        >
          {loading ? messages.pagination.loading : messages.pagination.loadMore}
        </Button>
      )}
    </>
  );
}
