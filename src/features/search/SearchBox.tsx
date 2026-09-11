"use client";

import { useState } from "react";
import Link from "next/link";
import { Info } from "lucide-react";
import { messages } from "@/i18n/messages";
import { TextField } from "@/features/ui/TextField";
import { Button } from "@/features/ui/Button";
import { Card } from "@/features/ui/Card";
import { Badge } from "@/features/ui/Badge";

type Result =
  | { type: "person"; id: string; slug: string; name: string; score: number; occupation?: string }
  | { type: "source"; id: string; title: string; score: number }
  | { type: "event"; id: string; participant?: string; date?: string; score: number };

export function SearchBox() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[] | null>(null);
  const [searched, setSearched] = useState(false);

  async function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = query.trim();
    if (!q) return;

    const response = await fetch(`/api/v1/search?q=${encodeURIComponent(q)}`);
    if (response.ok) {
      const body = (await response.json()) as { results: Result[] };
      setResults(body.results);
      setSearched(true);
    }
  }

  return (
    <div data-testid="search-box">
      <form onSubmit={handleSearch} className="inline-form">
        <TextField
          label={messages.search.title}
          value={query}
          hint={
            <span className="search-hint">
              <Info size={14} aria-hidden="true" />
              <span>{messages.search.examplesHint}</span>
            </span>
          }
          onChange={(event) => setQuery(event.target.value)}
          placeholder={messages.search.placeholder}
        />
        <Button type="submit">{messages.search.submit}</Button>
      </form>

      {!searched && results === null && (
        <p className="empty-state">{messages.search.empty}</p>
      )}
      {searched && results !== null && results.length === 0 && (
        <p className="empty-state" data-testid="search-no-results">
          {messages.search.noResults}
        </p>
      )}
      {results !== null && results.length > 0 && (
        <ul className="list-clean" data-testid="search-results">
          {results.map((result) => (
            <li key={`${result.type}-${result.id}`}>
              {result.type === "person" ? (
                <Link href={`/people/${result.slug}`} className="person-link">
                  <Card padded={false} className="list-item">
                    <span className="list-item-name">{result.name}</span>
                    <Badge>{messages.search.person}</Badge>
                    {result.occupation && (
                      <span className="list-item-meta">{result.occupation}</span>
                    )}
                  </Card>
                </Link>
              ) : result.type === "source" ? (
                <Card padded={false} className="list-item">
                  <span className="list-item-name">{result.title}</span>
                  <Badge>{messages.search.source}</Badge>
                </Card>
              ) : (
                <Card padded={false} className="list-item">
                  <span className="list-item-name">
                    {result.participant ?? messages.search.event}
                  </span>
                  {result.date && (
                    <span className="list-item-meta">{result.date}</span>
                  )}
                  <Badge>{messages.search.event}</Badge>
                </Card>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}