"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { messages } from "@/i18n/messages";
import { TextField } from "@/features/ui/TextField";
import { Button } from "@/features/ui/Button";
import { Card } from "@/features/ui/Card";

type Status = "idle" | "success" | "error";

export type CommentItem = {
  id: string;
  body: string;
  author: string;
  createdAt: string;
};

export function CommentSection({
  treeId,
  objectType,
  objectId,
  items,
}: {
  treeId: string;
  objectType: string;
  objectId: string;
  items: CommentItem[];
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = body.trim();
    if (!text) return;

    const response = await fetch("/api/v1/comments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ treeId, objectType, objectId, body: text }),
    });
    if (response.ok) {
      setBody("");
      setStatus("success");
      router.refresh();
    } else {
      setStatus("error");
    }
  }

  return (
    <Card padded data-testid="comment-section">
      <h3 className="person-summary-card-title">
        <MessageCircle aria-hidden="true" />
        {messages.collaboration.commentsTitle}
      </h3>
      {items.length === 0 ? (
        <p className="empty-state">{messages.collaboration.commentsEmpty}</p>
      ) : (
        <ul className="comment-list">
          {items.map((comment) => (
            <li key={comment.id} className="comment-item">
              <p className="comment-body">{comment.body}</p>
              <p className="list-item-meta">
                {messages.collaboration.actorOn.replace("{actor}", comment.author)}
              </p>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={handleSubmit} className="comment-form">
        <TextField
          label={messages.collaboration.addComment}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder={messages.collaboration.commentPlaceholder}
        />
        <Button type="submit" disabled={!body.trim()}>
          {messages.collaboration.submit}
        </Button>
        {status === "success" && (
          <p role="status" className="status-msg status-success">
            {messages.collaboration.commented}
          </p>
        )}
        {status === "error" && (
          <p role="alert" className="status-msg status-error">
            {messages.collaboration.error}
          </p>
        )}
      </form>
    </Card>
  );
}