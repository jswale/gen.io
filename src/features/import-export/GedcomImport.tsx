"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMessages } from "@/i18n/locale-context";
import { Button } from "@/features/ui/Button";
import { TextField } from "@/features/ui/TextField";
import { readImportStream, type ImportUnhandled } from "@/features/import-export/import-stream";
import { decodeGedcomText } from "@/features/import-export/gedcom-file";

type Status = "idle" | "importing" | "created" | "error";

/** Import GEDCOM en popup : crée toujours un nouvel arbre (pas de fusion
 * dans un arbre existant) et accepte le fichier par sélection ou par
 * glisser-déposer sur la zone de dépôt. Import direct (sans étape
 * d'aperçu) : le bouton se désactive et affiche un indicateur de
 * chargement dès le clic, pour empêcher tout double import. */
export function GedcomImport({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const t = useMessages();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [newName, setNewName] = useState("");
  const [content, setContent] = useState("");
  const [fileName, setFileName] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [unhandled, setUnhandled] = useState<ImportUnhandled[] | null>(null);
  const [targetTree, setTargetTree] = useState<{ id: string; slug: string } | null>(null);

  function processFile(file: File) {
    setFileName(file.name);
    file.arrayBuffer().then((buffer) => {
      setContent(decodeGedcomText(buffer));
      setStatus("idle");
    });
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) processFile(file);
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
    const file = event.dataTransfer.files?.[0];
    if (file) processFile(file);
  }

  async function handleImport() {
    if (!content.trim() || status === "importing") return;
    setStatus("importing");
    setProgress(null);
    try {
      const { id: treeId, slug: treeSlug } = await createTargetTree();
      const response = await fetch("/api/v1/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ treeId, content, confirm: true }),
      });
      if (!response.ok) throw new Error("confirm-failed");
      const result = await readImportStream(response, (done, total) => setProgress({ done, total }));
      setStatus("created");
      router.refresh();
      if (result?.unhandled && result.unhandled.length > 0) {
        // Des éléments du fichier n'ont pas pu être importés (sources,
        // médias…) : on garde la popup ouverte pour les signaler plutôt que
        // de rediriger aussitôt vers le nouvel arbre, ce qui les rendrait
        // invisibles à l'utilisateur.
        setUnhandled(result.unhandled);
        setTargetTree({ id: treeId, slug: treeSlug });
      } else {
        onClose();
        // Les pages d'arbre sont adressées par slug (`/trees/[slug]`), pas
        // par id — pousser l'id menait à un 404 juste après un import réussi.
        router.push(`/trees/${treeSlug}`);
      }
    } catch {
      setStatus("error");
    }
  }

  function handleGoToTree() {
    if (!targetTree) return;
    onClose();
    router.push(`/trees/${targetTree.slug}`);
  }

  async function createTargetTree(): Promise<{ id: string; slug: string }> {
    const name = newName.trim() || "Arbre importé";
    const response = await fetch("/api/v1/trees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!response.ok) throw new Error("create-failed");
    const body = (await response.json()) as { tree: { id: string; slug: string } };
    return body.tree;
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal modal-lg"
        role="dialog"
        aria-modal="true"
        data-testid="gedcom-import"
      >
        <div className="gedcom-import-head">
          <h3 className="card-title">{t.importExport.ctaTitle}</h3>
          <button type="button" className="auth-switch" onClick={onClose}>
            {t.importExport.ctaClose}
          </button>
        </div>

        <div
          className={`gedcom-dropzone${isDragging ? " gedcom-dropzone-active" : ""}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".ged,.gedcom,.txt,.json"
            aria-label={t.importExport.fileLabel}
            onChange={handleFileChange}
            className="input"
          />
          <p className="list-item-meta">{t.importExport.dropHint}</p>
          {fileName && (
            <p data-testid="gedcom-file">
              {t.importExport.selectedFile.replace("{name}", fileName)}
            </p>
          )}
        </div>

        <TextField
          label={t.importExport.targetCreateName}
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          placeholder={t.importExport.targetCreatePlaceholder}
        />

        <div className="media-upload">
          <Button
            onClick={handleImport}
            disabled={!content.trim() || status === "importing"}
            aria-busy={status === "importing"}
          >
            {status === "importing" && (
              <span className="btn-spinner" aria-hidden="true" />
            )}
            {status === "importing"
              ? t.importExport.importing
              : t.importExport.importConfirm}
          </Button>
        </div>

        {status === "importing" && progress && (
          <div
            className="gedcom-progress"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={progress.total}
            aria-valuenow={progress.done}
            style={
              {
                "--gedcom-progress-percent": `${
                  progress.total > 0 ? (progress.done / progress.total) * 100 : 0
                }%`,
              } as React.CSSProperties
            }
          >
            <div className="gedcom-progress-fill" aria-hidden="true" />
            <span className="gedcom-progress-label" role="status">
              {t.importExport.importingProgress
                .replace("{done}", String(progress.done))
                .replace("{total}", String(progress.total))}
            </span>
          </div>
        )}

        {status === "error" && (
          <p role="alert" className="status-msg status-error">
            {t.importExport.importError}
          </p>
        )}

        {status === "created" && unhandled && unhandled.length > 0 && (
          <div data-testid="gedcom-unhandled" className="gedcom-unhandled">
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
            <Button onClick={handleGoToTree}>{t.importExport.goToTree}</Button>
          </div>
        )}
      </div>
    </div>
  );
}
