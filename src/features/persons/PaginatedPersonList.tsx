"use client";

import { useEffect, useRef, useState } from "react";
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

/** Délai avant d'interroger l'API pendant la frappe dans la recherche. */
export const SEARCH_DEBOUNCE_MS = 300;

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
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>("grid");
  // Numéro de la dernière requête lancée : une réponse plus ancienne
  // (frappe rapide) ne doit pas écraser les résultats plus récents.
  const requestId = useRef(0);

  // La recherche porte sur toutes les personnes de l'arbre, côté serveur,
  // et non sur la seule page déjà chargée.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    load(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [treeId, refreshKey, query]);

  async function load(cursor: string | null) {
    const current = ++requestId.current;
    setLoading(true);
    const params = new URLSearchParams({ take: "50" });
    if (cursor) params.set("cursor", cursor);
    if (query) params.set("q", query);
    const response = await fetch(`/api/v1/trees/${treeId}/persons?${params}`);
    if (current !== requestId.current) return;
    if (!response.ok) {
      setLoading(false);
      return;
    }
    const body = (await response.json()) as {
      persons: PersonRow[];
      nextCursor: string | null;
      hasMore: boolean;
    };
    if (current !== requestId.current) return;
    setPersons((prev) => (cursor ? [...prev, ...body.persons] : body.persons));
    setNextCursor(body.nextCursor);
    setHasMore(body.hasMore);
    setLoading(false);
  }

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

  if (!loading && persons.length === 0 && !query && !search) {
    return (
      <>
        <div className="person-list-head">
          <p className="person-list-count">
            {messages.persons.countInTree.replace("{count}", String(totalCount))}
          </p>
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
        <p className="person-list-count">
          {messages.persons.countInTree.replace("{count}", String(totalCount))}
        </p>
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
        {messages.pagination.showing.replace("{count}", String(persons.length))}
      </p>

      {persons.length === 0 && !loading ? (
        <div className="empty-state" data-testid="no-search-results">
          <p>{messages.persons.searchEmpty}</p>
        </div>
      ) : view === "grid" ? (
        <ul className="person-grid" data-testid="person-list">
          {persons.map((person) => {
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
          {persons.map((person) => {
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
