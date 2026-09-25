"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMessages } from "@/i18n/locale-context";
import { Button } from "@/features/ui/Button";
import { Card } from "@/features/ui/Card";
import { Badge } from "@/features/ui/Badge";
import { readImportStream, type ImportUnhandled } from "@/features/import-export/import-stream";

type PreviewPerson = {
  givenNames: string[];
  surnameParts: string[];
  displayForm: string;
  duplicate?: { slug: string; displayForm: string };
};

type Status = "idle" | "importing" | "created" | "error";

export function ImportExportPanel({
  treeId,
  recentImportId,
}: {
  treeId: string;
  recentImportId: string | null;
}) {
  const router = useRouter();
  const t = useMessages();
  const [content, setContent] = useState("");
  const [preview, setPreview] = useState<PreviewPerson[] | null>(null);
  const [format, setFormat] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [createdCount, setCreatedCount] = useState<number | null>(null);
  const [pendingRollback, setPendingRollback] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [unhandled, setUnhandled] = useState<ImportUnhandled[] | null>(null);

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
        unhandled?: ImportUnhandled[];
      };
      setPreview(body.preview);
      setFormat(body.format);
      setUnhandled(body.unhandled ?? null);
      setStatus("idle");
    } else {
      setStatus("error");
    }
  }

  async function handleConfirm() {
    setStatus("importing");
    setProgress(null);
    const response = await fetch("/api/v1/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ treeId, content, confirm: true }),
    });
    if (response.ok) {
      try {
        const result = await readImportStream(response, (done, total) => setProgress({ done, total }));
        setCreatedCount(result?.created ?? null);
        setUnhandled(result?.unhandled ?? null);
        setStatus("created");
        setPreview(null);
        router.refresh();
      } catch {
        setStatus("error");
      }
    } else {
      setStatus("error");
    }
    setProgress(null);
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
      <h3 className="card-title">{t.importExport.title}</h3>

      <h4 className="subtitle">{t.importExport.importTitle}</h4>
      <textarea
        className="input import-textarea"
        value={content}
        onChange={(event) => setContent(event.target.value)}
        placeholder={t.importExport.importContentPlaceholder}
        aria-label={t.importExport.importContentLabel}
      />
      <div className="media-upload">
        <Button onClick={handlePreview} disabled={!content.trim()}>
          {t.importExport.importPreview}
        </Button>
        {preview && (
          <Button onClick={handleConfirm} disabled={status === "importing"} aria-busy={status === "importing"}>
            {status === "importing" ? t.importExport.importing : t.importExport.importConfirm}
          </Button>
        )}
      </div>

      {status === "importing" && progress && (
        <p role="status" className="list-item-meta">
          {t.importExport.importingProgress
            .replace("{done}", String(progress.done))
            .replace("{total}", String(progress.total))}
        </p>
      )}

      {preview && (
        <div data-testid="import-preview">
          <p className="section-title-inline">
            {t.importExport.previewTitle} ({format})
          </p>
          <ul className="list-clean">
            {preview.map((person, index) => (
              <li key={index}>
                <Card padded={false} className="list-item">
                  <span className="list-item-name">{person.displayForm}</span>
                  {person.duplicate && (
                    <Badge>{t.importExport.duplicate}</Badge>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        </div>
      )}

      {status === "created" && createdCount !== null && (
        <p role="status" data-testid="import-created" className="status-msg status-success">
          {t.importExport.created.replace("{count}", String(createdCount))}
        </p>
      )}
      {status === "error" && (
        <p role="alert" className="status-msg status-error">
          {t.importExport.importError}
        </p>
      )}
      {unhandled && unhandled.length > 0 && (
        <div data-testid="import-unhandled" className="gedcom-unhandled">
          <p className="section-title-inline">{t.importExport.unhandledTitle}</p>
          <p className="list-item-meta">{t.importExport.unhandledIntro}</p>
          <ul className="list-clean">
            {unhandled.map((item, index) => (
              <li key={index}>
                {t.importExport.unhandledItem
                  .replace("{context}", item.context)
                  .replace("{tag}", item.tag)
                  .replace("{count}", String(item.count))}
              </li>
            ))}
          </ul>
        </div>
      )}
      {(pendingRollback ?? recentImportId) && (
        <Button
          variant="ghost"
          onClick={handleRollback}
          data-testid="rollback-import"
        >
          {t.importExport.rollback}
        </Button>
      )}

      <h4 className="subtitle">{t.importExport.exportTitle}</h4>
      <div className="media-upload">
        <Button variant="ghost" onClick={() => handleExport("json")}>
          {t.importExport.exportJson}
        </Button>
        <Button variant="ghost" onClick={() => handleExport("csv")}>
          {t.importExport.exportCsv}
        </Button>
        <Button variant="ghost" onClick={() => handleExport("gedcom")}>
          {t.importExport.exportGedcom}
        </Button>
      </div>
    </Card>
  );
}