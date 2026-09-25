"use client";

// Écran 1 (Administration) : dépose ou sélectionne un fichier GEDCOM,
// l'envoie au serveur pour parsing + rapprochement (voir
// `gedcom-merge-sessions/route.ts`), puis redirige vers l'écran de
// comparaison avec l'identifiant de la session créée.

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { useMessages } from "@/i18n/locale-context";
import { Button } from "@/features/ui/Button";
import { Card } from "@/features/ui/Card";
import { decodeGedcomText } from "@/features/import-export/gedcom-file";

type Status = "idle" | "uploading" | "error";

export function GedcomMergeUpload({
  treeId,
  treeSlug,
  treeName,
  inDialog = false,
}: {
  treeId: string;
  treeSlug: string;
  treeName: string;
  /** Rendu dans la popup de la page Administration (`GedcomMergeDialog`) :
   * le titre et l'introduction sont portés par la popup elle-même. */
  inDialog?: boolean;
}) {
  const router = useRouter();
  const t = useMessages();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [status, setStatus] = useState<Status>("idle");

  function pickFile(candidate: File) {
    if (!/\.ged$/i.test(candidate.name)) {
      setStatus("error");
      return;
    }
    setFile(candidate);
    setStatus("idle");
  }

  function handleDragOver(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(true);
  }
  function handleDragLeave(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
  }
  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) pickFile(dropped);
  }
  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    if (selected) pickFile(selected);
  }

  async function handleSubmit() {
    if (!file) return;
    setStatus("uploading");
    try {
      const content = decodeGedcomText(await file.arrayBuffer());
      const response = await fetch(`/api/v1/trees/${treeId}/gedcom-merge-sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName: file.name, content }),
      });
      if (!response.ok) throw new Error("upload-failed");
      const body = (await response.json()) as { sessionId: string };
      router.push(`/trees/${treeSlug}/merge-import/${body.sessionId}`);
    } catch {
      setStatus("error");
    }
  }

  const Container = inDialog ? "div" : Card;

  return (
    <>
      {!inDialog && (
        <>
          <h2 className="section-title">{t.gedcomMerge.uploadTitle}</h2>
          <p className="list-item-meta gedcom-merge-upload-intro">
            {t.gedcomMerge.uploadIntro.replace("{treeName}", treeName)}
          </p>
        </>
      )}

      <Container className="gedcom-merge-upload-card">
        <div className="gedcom-merge-upload-head">
          <div className="gedcom-merge-icon-box">
            <Upload size={20} aria-hidden="true" />
          </div>
          <div>
            <div className="card-title">{t.gedcomMerge.uploadCardTitle}</div>
            <div className="list-item-meta">{t.gedcomMerge.uploadCardHint}</div>
          </div>
        </div>

        <div
          className={`gedcom-dropzone gedcom-dropzone--centered${isDragging ? " gedcom-dropzone-active" : ""}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".ged"
            aria-label={t.gedcomMerge.uploadCardTitle}
            onChange={handleFileChange}
            className="visually-hidden"
          />
          <p className="list-item-meta">{t.gedcomMerge.dropHint}</p>
          <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
            {t.gedcomMerge.browseButton}
          </Button>
          {file && <p data-testid="gedcom-merge-file">{t.gedcomMerge.selectedFile.replace("{name}", file.name)}</p>}
        </div>

        {status === "error" && (
          <p role="alert" className="status-msg status-error">
            {file ? t.gedcomMerge.uploadError : t.gedcomMerge.invalidFile}
          </p>
        )}

        <Button onClick={handleSubmit} disabled={!file || status === "uploading"} aria-busy={status === "uploading"}>
          {status === "uploading" ? t.gedcomMerge.uploading : t.gedcomMerge.submitButton}
        </Button>
      </Container>
    </>
  );
}
