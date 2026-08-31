"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { messages } from "@/i18n/messages";
import { Card } from "@/features/ui/Card";
import { Button } from "@/features/ui/Button";

export type TrashItem = {
  id: string;
  name: string;
  deletedAt: string | null;
};

export function TrashList({ items }: { items: TrashItem[] }) {
  const router = useRouter();
  const [error, setError] = useState(false);

  if (items.length === 0) {
    return (
      <div className="empty-state" data-testid="empty-trash">
        <p>{messages.trees.trashEmpty}</p>
      </div>
    );
  }

  async function handleRestore(id: string) {
    const response = await fetch(`/api/v1/trees/${id}`, {
      method: "PATCH",
    });
    if (response.ok) {
      router.refresh();
    } else {
      setError(true);
    }
  }

  return (
    <ul className="list-clean" data-testid="trash-list">
      {items.map((item) => (
        <li key={item.id}>
          <Card padded={false} className="list-item">
            <div className="source-list-main">
              <span className="list-item-name">{item.name}</span>
            </div>
            <Button
              variant="ghost"
              onClick={() => handleRestore(item.id)}
              disabled={error}
            >
              {messages.trees.restore}
            </Button>
          </Card>
        </li>
      ))}
    </ul>
  );
}