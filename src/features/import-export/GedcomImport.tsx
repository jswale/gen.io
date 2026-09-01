"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { messages } from "@/i18n/messages";
import { Button } from "@/features/ui/Button";
import { Card } from "@/features/ui/Card";
import { Badge } from "@/features/ui/Badge";
import { TextField } from "@/features/ui/TextField";

type PreviewPerson = {
  givenNames: string[];
  surnameParts: string[];
  displayForm: string;
  duplicate?: { slug: string; displayForm: string };
};

type TreeOption = { id: string; name: string };

type Status = "idle" | "previewing" | "previewed" | "created" | "error";

export function GedcomImport({ trees }: { trees: TreeOption[] }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"create" | "existing">("create");
  const [newName, setNewName] = useState("");
  const [targetTreeId, setTargetTreeId] = useState("");
  const [content, setContent] = useState("");
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<PreviewPerson[] | null>(null);
  const [status, setStatus] = useState<Status>("idle");

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    file.text().then((text) => {
      setContent(text);
      setStatus("idle");
      setPreview(null);
    });
  }

  async function resolveTreeId(): Promise<string> {
    if (mode === "existing" && targetTreeId) return targetTreeId;
    if (mode === "create") {
      const name = newName.trim() || "Arbre importé";
      const response = await fetch("/api/v1/trees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!response.ok) throw new Error("create-failed");
      const body = (await response.json()) as { tree: { id: string } };
      return body.tree.id;
    }
    throw new Error("no-target");
  }

  async function handlePreview() {
    if (!content.trim()) return;
    setStatus("previewing");
    try {
      const treeId = await resolveTreeId();
      const response = await fetch("/api/v1/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ treeId, content }),
      });
      if (!response.ok) throw new Error("preview-failed");
      const body = (await response.json()) as { preview: PreviewPerson[] };
      setPreview(body.preview);
      setStatus("previewed");
    } catch {
      setStatus("error");
    }
  }

  async function handleConfirm() {
    if (!content.trim() || !preview) return;
    try {
      const treeId = await resolveTreeId();
      const response = await fetch("/api/v1/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ treeId, content, confirm: true }),
      });
      if (!response.ok) throw new Error("confirm-failed");
      setStatus("created");
      setOpen(false);
      router.refresh();
      router.push(`/arbres/${treeId}`);
    } catch {
      setStatus("error");
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        className="import-cta"
        data-testid="gedcom-cta"
        onClick={() => setOpen(true)}
      >
        <span className="import-cta-icon" aria-hidden="true">
          ⤓
        </span>
        <span className="import-cta-text">
          <strong>{messages.importExport.ctaTitle}</strong>
          <small>{messages.importExport.ctaBody}</small>
        </span>
      </button>
    );
  }

  return (
    <Card data-testid="gedcom-import" className="gedcom-import">
      <div className="gedcom-import-head">
        <h3 className="card-title">{messages.importExport.ctaTitle}</h3>
        <button
          type="button"
          className="auth-switch"
          onClick={() => setOpen(false)}
        >
          {messages.importExport.ctaClose}
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".ged,.gedcom,.txt,.json"
        aria-label={messages.importExport.fileLabel}
        onChange={handleFileChange}
        className="input"
      />
      <p className="list-item-meta">{messages.importExport.fileHint}</p>
      {fileName && (
        <p data-testid="gedcom-file">
          {messages.importExport.selectedFile.replace("{name}", fileName)}
        </p>
      )}

      <div className="gedcom-target">
        <p className="section-title-inline">{messages.importExport.targetTitle}</p>
        <label className="radio-row">
          <input
            type="radio"
            name="gedcom-target"
            checked={mode === "create"}
            onChange={() => setMode("create")}
          />
          {messages.importExport.targetCreate}
        </label>
        {mode === "create" && (
          <TextField
            label={messages.importExport.targetCreateName}
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder={messages.importExport.targetCreatePlaceholder}
          />
        )}

        <label className="radio-row">
          <input
            type="radio"
            name="gedcom-target"
            checked={mode === "existing"}
            onChange={() => setMode("existing")}
          />
          {messages.importExport.targetExisting}
        </label>
        {mode === "existing" && trees.length > 0 ? (
          <select
            className="input"
            value={targetTreeId}
            onChange={(event) => setTargetTreeId(event.target.value)}
            aria-label={messages.importExport.targetExisting}
          >
            <option value="">—</option>
            {trees.map((tree) => (
              <option key={tree.id} value={tree.id}>
                {tree.name}
              </option>
            ))}
          </select>
        ) : mode === "existing" ? (
          <p className="list-item-meta">{messages.importExport.targetNone}</p>
        ) : null}
      </div>

      <div className="media-upload">
        <Button
          onClick={handlePreview}
          disabled={!content.trim() || status === "previewing"}
        >
          {status === "previewing"
            ? messages.importExport.previewing
            : messages.importExport.importPreview}
        </Button>
        {preview && (
          <Button onClick={handleConfirm}>
            {messages.importExport.importConfirm}
          </Button>
        )}
      </div>

      {status === "error" && (
        <p role="alert" className="status-msg status-error">
          {messages.importExport.importError}
        </p>
      )}

      {preview && (
        <div data-testid="gedcom-preview">
          <p className="section-title-inline">{messages.importExport.previewTitle}</p>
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
    </Card>
  );
}