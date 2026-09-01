"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { messages } from "@/i18n/messages";
import { Button } from "@/features/ui/Button";
import { Card } from "@/features/ui/Card";
import { Badge } from "@/features/ui/Badge";

type PreviewPerson = {
  givenNames: string[];
  surnameParts: string[];
  displayForm: string;
  duplicate?: { slug: string; displayForm: string };
};

type Status = "idle" | "created" | "error";

export function ImportExportPanel({
  treeId,
  recentImportId,
}: {
  treeId: string;
  recentImportId: string | null;
}) {
  const router = useRouter();
  const [content, setContent] = useState("");
  const [preview, setPreview] = useState<PreviewPerson[] | null>(null);
  const [format, setFormat] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [createdCount, setCreatedCount] = useState<number | null>(null);
  const [pendingRollback, setPendingRollback] = useState<string | null>(null);

  async function handlePreview() {
    const response = await fetch("/api/v1/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ treeId, content }),
    });
    if (response.ok) {
      const body = (await response.json()) as {
        format: string;
        preview: PreviewPerson[];
      };
      setPreview(body.preview);
      setFormat(body.format);
      setStatus("idle");
    } else {
      setStatus("error");
    }
  }

  async function handleConfirm() {
    const response = await fetch("/api/v1/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ treeId, content, confirm: true }),
    });
    if (response.ok) {
      const body = (await response.json()) as {
        import: { id: string; created: number };
      };
      setCreatedCount(body.import.created);
      setStatus("created");
      setPreview(null);
      router.refresh();
    } else {
      setStatus("error");
    }
  }

  async function handleRollback() {
    const id = pendingRollback ?? recentImportId;
    if (!id) return;
    const response = await fetch(`/api/v1/import/${id}/rollback`, {
      method: "POST",
    });
    if (response.ok) {
      setStatus("idle");
      setPendingRollback(null);
      router.refresh();
    }
  }

  async function handleExport(formatName: string) {
    // Téléchargement d'un fichier (Content-Disposition: attachment).
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = `/api/v1/export?treeId=${treeId}&format=${formatName}`;
  }

  return (
    <Card data-testid="import-export-panel">
      <h3 className="card-title">{messages.importExport.title}</h3>

      <h4 className="subtitle">{messages.importExport.importTitle}</h4>
      <textarea
        className="input import-textarea"
        value={content}
        onChange={(event) => setContent(event.target.value)}
        placeholder={messages.importExport.importContentPlaceholder}
        aria-label={messages.importExport.importContentLabel}
      />
      <div className="media-upload">
        <Button onClick={handlePreview} disabled={!content.trim()}>
          {messages.importExport.importPreview}
        </Button>
        {preview && (
          <Button onClick={handleConfirm}>
            {messages.importExport.importConfirm}
          </Button>
        )}
      </div>

      {preview && (
        <div data-testid="import-preview">
          <p className="section-title-inline">
            {messages.importExport.previewTitle} ({format})
          </p>
          <ul className="list-clean">
            {preview.map((person, index) => (
              <li key={index}>
                <Card padded={false} className="list-item">
                  <span className="list-item-name">{person.displayForm}</span>
                  {person.duplicate && (
                    <Badge>{messages.importExport.duplicate}</Badge>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        </div>
      )}

      {status === "created" && createdCount !== null && (
        <p role="status" data-testid="import-created" className="status-msg status-success">
          {messages.importExport.created.replace("{count}", String(createdCount))}
        </p>
      )}
      {status === "error" && (
        <p role="alert" className="status-msg status-error">
          {messages.importExport.importError}
        </p>
      )}
      {(pendingRollback ?? recentImportId) && (
        <Button
          variant="ghost"
          onClick={handleRollback}
          data-testid="rollback-import"
        >
          {messages.importExport.rollback}
        </Button>
      )}

      <h4 className="subtitle">{messages.importExport.exportTitle}</h4>
      <div className="media-upload">
        <Button variant="ghost" onClick={() => handleExport("json")}>
          {messages.importExport.exportJson}
        </Button>
        <Button variant="ghost" onClick={() => handleExport("csv")}>
          {messages.importExport.exportCsv}
        </Button>
        <Button variant="ghost" onClick={() => handleExport("gedcom")}>
          {messages.importExport.exportGedcom}
        </Button>
      </div>
    </Card>
  );
}