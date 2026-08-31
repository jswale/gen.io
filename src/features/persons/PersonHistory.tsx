"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { messages } from "@/i18n/messages";
import { Card } from "@/features/ui/Card";
import { Button } from "@/features/ui/Button";
import { Badge } from "@/features/ui/Badge";
import type { Name } from "@/lib/domain/names/name";

export type HistoryItem = {
  id: string;
  action: string;
  actor: string | null;
  createdAt: string;
  previousName?: Name;
  newName?: Name;
};

const ACTION_LABELS: Record<string, string> = {
  CREATE: messages.persons.actionCreate,
  UPDATE: messages.persons.actionUpdate,
  RESTORE: messages.persons.actionRestore,
  DELETE: messages.persons.actionDelete,
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function PersonHistory({ personId, items }: { personId: string; items: HistoryItem[] }) {
  const router = useRouter();
  const [error, setError] = useState(false);

  if (items.length === 0) {
    return (
      <div className="empty-state" data-testid="empty-history">
        <p>{messages.persons.historyEmpty}</p>
      </div>
    );
  }

  async function handleRestore() {
    const response = await fetch(`/api/v1/persons/${personId}/restore`, {
      method: "POST",
    });
    if (response.ok) {
      router.refresh();
    } else {
      setError(true);
    }
  }

  return (
    <ol className="timeline" data-testid="history-list">
      {items.map((item) => (
        <li key={item.id} className="timeline-item">
          <Card className="timeline-card">
            <div className="timeline-head">
              <Badge>{ACTION_LABELS[item.action] ?? item.action}</Badge>
              <span className="timeline-date">
                {messages.persons.editedAt
                  .replace("{actor}", item.actor ?? "system")
                  .replace("{date}", formatDate(item.createdAt))}
              </span>
            </div>
            {item.previousName && item.newName && (
              <p className="timeline-desc">
                {messages.persons.fromTo
                  .replace("{from}", item.previousName.displayForm)
                  .replace("{to}", item.newName.displayForm)}
              </p>
            )}
            {item.action === "RESTORE" && item.newName && (
              <p className="timeline-desc">{item.newName.displayForm}</p>
            )}
            {item.action === "UPDATE" && (
              <div className="history-actions">
                <Button
                  variant="ghost"
                  onClick={handleRestore}
                  disabled={error}
                >
                  {messages.persons.restoreButton}
                </Button>
              </div>
            )}
          </Card>
        </li>
      ))}
    </ol>
  );
}