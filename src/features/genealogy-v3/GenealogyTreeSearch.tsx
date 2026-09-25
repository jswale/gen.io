"use client";

// Champ de recherche de personnes de la toolbar de l'arbre (voir
// `GenealogyTreeLoader`) : réutilise l'API de recherche globale
// (`/api/v1/search`), restreinte à ce seul arbre (`treeId`) et aux
// personnes (`type=person`). Sélectionner un résultat recentre l'arbre sur
// cette personne via `onSelect`, qui appelle `handleSwitchPivot` côté
// `GenealogyTreeLoader` — même mécanisme que cliquer « Afficher son arbre
// généalogique » sur une carte déjà affichée, mais pour une personne pas
// forcément visible à l'écran.

import { useEffect, useRef, useState } from "react";
import { messages } from "@/i18n/messages";

type PersonResult = {
  type: "person";
  id: string;
  slug: string;
  name: string;
  score: number;
  occupation?: string;
};

export function GenealogyTreeSearch({
  treeId,
  onSelect,
}: {
  treeId: string;
  onSelect: (personId: string, slug: string, label: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PersonResult[]>([]);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Recherche différée (200ms) pour éviter une requête à chaque frappe ;
  // `AbortController` annule la requête en vol si une frappe suivante arrive
  // avant la réponse, pour ne jamais afficher un résultat obsolète.
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      fetch(
        `/api/v1/search?q=${encodeURIComponent(trimmed)}&treeId=${encodeURIComponent(treeId)}&type=person`,
        { signal: controller.signal },
      )
        .then((response) => (response.ok ? response.json() : null))
        .then((body: { results: PersonResult[] } | null) => {
          if (!body) return;
          setResults(body.results.slice(0, 8));
          setOpen(true);
        })
        .catch(() => {
          // Requête annulée par la frappe suivante — rien à faire.
        });
    }, 200);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [query, treeId]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function handleSelect(result: PersonResult) {
    onSelect(result.id, result.slug, result.name);
    setQuery("");
    setResults([]);
    setOpen(false);
  }

  const trimmedQuery = query.trim();

  return (
    <div className="genealogy-search" ref={containerRef}>
      <input
        type="search"
        className="input genealogy-search-input"
        placeholder={messages.persons.searchPlaceholder}
        aria-label={messages.persons.searchPlaceholder}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onFocus={() => results.length > 0 && setOpen(true)}
      />
      {open && results.length > 0 && (
        <ul className="genealogy-search-results" data-testid="genealogy-search-results">
          {results.map((result) => (
            <li key={result.id}>
              <button
                type="button"
                className="genealogy-search-result"
                onClick={() => handleSelect(result)}
              >
                <span className="genealogy-search-result-name">{result.name}</span>
                {result.occupation && (
                  <span className="genealogy-search-result-meta">{result.occupation}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && trimmedQuery && results.length === 0 && (
        <div
          className="genealogy-search-results genealogy-search-empty"
          data-testid="genealogy-search-empty"
        >
          {messages.persons.searchEmpty}
        </div>
      )}
    </div>
  );
}
