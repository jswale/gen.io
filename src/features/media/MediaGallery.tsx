"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { messages } from "@/i18n/messages";
import { Button } from "@/features/ui/Button";
import { Card } from "@/features/ui/Card";
import { Badge } from "@/features/ui/Badge";

type Status = "idle" | "success" | "error";

export type MediaItem = {
  id: string;
  filename: string;
  type: string;
  mimeType: string;
  size: number;
  title?: string;
  sensitivity: string;
};

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export function MediaGallery({
  treeId,
  personId,
  items,
}: {
  treeId: string;
  personId: string;
  items: MediaItem[];
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<Status>("idle");

  async function handleUpload() {
    if (!file) return;
    const form = new FormData();
    form.set("treeId", treeId);
    form.set("personId", personId);
    form.set("file", file);

    const response = await fetch("/api/v1/media", {
      method: "POST",
      body: form,
    });
    if (response.ok) {
      setFile(null);
      setStatus("success");
      router.refresh();
    } else {
      setStatus("error");
    }
  }

  async function handleDelete(id: string) {
    const response = await fetch(`/api/v1/media/${id}`, { method: "DELETE" });
    if (response.ok) {
      setStatus("success");
      router.refresh();
    }
  }

  return (
    <>
      <Card data-testid="media-gallery">
        <h3 className="card-title">{messages.media.title}</h3>
        {items.length === 0 ? (
          <div className="empty-state" data-testid="empty-media">
            <p>{messages.media.empty}</p>
          </div>
        ) : (
          <ul className="media-grid">
            {items.map((media) => (
              <li key={media.id} className="media-item">
                <a
                  className="media-thumb"
                  href={`/api/v1/media/${media.id}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span>{media.type}</span>
                </a>
                <div className="media-info">
                  <span className="media-filename">
                    {media.title ?? media.filename}
                  </span>
                  <span className="list-item-meta">{formatSize(media.size)}</span>
                </div>
                {media.sensitivity === "SENSITIVE" && (
                  <Badge>{messages.media.sensitive}</Badge>
                )}
                <button
                  type="button"
                  className="media-delete"
                  onClick={() => handleDelete(media.id)}
                  aria-label={`${messages.media.delete} : ${media.filename}`}
                >
                  {messages.media.delete}
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="media-upload">
          <input
            type="file"
            aria-label={messages.media.fileLabel}
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
          <Button onClick={handleUpload} disabled={!file}>
            {messages.media.upload}
          </Button>
        </div>
        {status === "success" && (
          <p role="status" className="status-msg status-success">
            {messages.media.uploaded}
          </p>
        )}
        {status === "error" && (
          <p role="alert" className="status-msg status-error">
            {messages.media.error}
          </p>
        )}
      </Card>
    </>
  );
}