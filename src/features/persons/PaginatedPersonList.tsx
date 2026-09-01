"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { messages } from "@/i18n/messages";
import { Card } from "@/features/ui/Card";
import { Badge } from "@/features/ui/Badge";
import { Button } from "@/features/ui/Button";

type PersonRow = {
  id: string;
  slug: string;
  name: { displayForm: string; originalForm?: string };
};

export function PaginatedPersonList({
  treeId,
  refreshKey,
}: {
  treeId: string;
  refreshKey: number;
}) {
  const [persons, setPersons] = useState<PersonRow[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);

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

  if (!loading && persons.length === 0) {
    return (
      <div className="empty-state" data-testid="empty-persons">
        <p>{messages.trees.personsEmpty}</p>
      </div>
    );
  }

  return (
    <>
      <p className="list-item-meta" data-testid="person-count">
        {messages.pagination.showing.replace("{count}", String(persons.length))}
      </p>
      <ul className="list-clean" data-testid="person-list">
        {persons.map((person) => (
          <li key={person.id}>
            <Link href={`/personnes/${person.slug}`} className="person-link">
              <Card padded={false} className="list-item">
                <span className="list-item-name">{person.name.displayForm}</span>
                {person.name.originalForm &&
                  person.name.originalForm !== person.name.displayForm && (
                    <Badge>{person.name.originalForm}</Badge>
                  )}
              </Card>
            </Link>
          </li>
        ))}
      </ul>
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