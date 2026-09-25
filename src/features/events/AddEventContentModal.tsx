"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Image, FileText, BookOpen, Quote, type LucideIcon } from "lucide-react";
import { messages } from "@/i18n/messages";
import { TextField } from "@/features/ui/TextField";
import { Button } from "@/features/ui/Button";

type Status = "idle" | "success" | "error";
type ContentType = "photo" | "document" | "story" | "source";

export type EventOption = {
  id: string;
  label: string;
  /** Personne à qui rattacher le contenu ajouté sur cet événement. */
  subjectId: string;
};

const CONTENT_TYPES: { key: ContentType; icon: LucideIcon; label: () => string }[] = [
  { key: "photo", icon: Image, label: () => messages.events.contentTypePhoto },
  { key: "document", icon: FileText, label: () => messages.events.contentTypeDocument },
  { key: "story", icon: BookOpen, label: () => messages.events.contentTypeStory },
  { key: "source", icon: Quote, label: () => messages.events.contentTypeSource },
];

export function AddEventContentModal({
  treeId,
  personId,
  personName,
  events,
  initialEventId,
  onClose,
}: {
  treeId: string;
  /** Personne à qui rattacher le contenu quand aucun événement n'est choisi. */
  personId: string;
  personName: string;
  events: EventOption[];
  initialEventId?: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [eventId, setEventId] = useState(initialEventId ?? "");
  const subjectId = events.find((option) => option.id === eventId)?.subjectId ?? personId;
  const [contentType, setContentType] = useState<ContentType>("photo");
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [title, setTitle] = useState("");
  const [sourceReference, setSourceReference] = useState("");
  const [body, setBody] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  const canSubmit =
    contentType === "photo" || contentType === "document"
      ? file !== null
      : contentType === "source"
        ? sourceReference.trim() !== ""
        : body.trim() !== "" && eventId !== "";

  async function handleSubmit(formEvent: React.FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!canSubmit) return;

    let ok = false;
    if (contentType === "photo" || contentType === "document") {
      const form = new FormData();
      form.set("treeId", treeId);
      form.set("eventId", eventId);
      form.set("personId", subjectId);
      if (title.trim()) form.set("title", title.trim());
      form.set("file", file as File);
      const response = await fetch("/api/v1/media", { method: "POST", body: form });
      ok = response.ok;
    } else if (contentType === "source") {
      const response = await fetch("/api/v1/assertions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          treeId,
          subjectId,
          eventId,
          predicate: "OTHER",
          value: sourceReference.trim(),
          sourceTitle: sourceReference.trim(),
          confidence: "MEDIUM",
        }),
      });
      ok = response.ok;
    } else {
      const response = await fetch("/api/v1/stories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          treeId,
          eventId,
          body: body.trim(),
          ...(title.trim() ? { title: title.trim() } : {}),
        }),
      });
      ok = response.ok;
    }

    if (ok) {
      router.refresh();
      onClose();
    } else {
      setStatus("error");
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(mouseEvent) => {
        if (mouseEvent.target === mouseEvent.currentTarget) onClose();
      }}
    >
      <div className="modal modal-lg" role="dialog" aria-modal="true" data-testid="add-event-content-modal">
        <h3 className="event-content-modal-title">{messages.events.addContentModalTitle}</h3>
        <p className="event-content-modal-subtitle">
          {messages.events.addContentModalSubtitle.replace("{name}", personName)}
        </p>

        <form onSubmit={handleSubmit} className="event-content-form">
          <div className="field">
            <label className="field-label">{messages.events.contentTypeLabel}</label>
            <div className="content-type-tabs" role="group" aria-label={messages.events.contentTypeLabel}>
              {CONTENT_TYPES.map((type) => (
                <button
                  key={type.key}
                  type="button"
                  className={
                    contentType === type.key
                      ? "content-type-tab content-type-tab-active"
                      : "content-type-tab"
                  }
                  aria-pressed={contentType === type.key}
                  onClick={() => {
                    setContentType(type.key);
                    if (type.key === "story" && eventId === "") {
                      setEventId(events[0]?.id ?? "");
                    }
                  }}
                >
                  <type.icon size={18} aria-hidden="true" />
                  {type.label()}
                </button>
              ))}
            </div>
          </div>

          {(contentType === "photo" || contentType === "document" || contentType === "story") && (
            <TextField
              label={messages.events.contentTitleLabel}
              value={title}
              onChange={(inputEvent) => setTitle(inputEvent.target.value)}
              placeholder={messages.events.contentTitlePlaceholder}
            />
          )}

          {(contentType === "photo" || contentType === "document") && (
            <div className="field">
              <input
                ref={fileInputRef}
                type="file"
                hidden
                onChange={(inputEvent) => setFile(inputEvent.target.files?.[0] ?? null)}
              />
              <div
                className={dragActive ? "content-dropzone content-dropzone-active" : "content-dropzone"}
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(keyEvent) => {
                  if (keyEvent.key === "Enter" || keyEvent.key === " ") fileInputRef.current?.click();
                }}
                onDragOver={(dragEvent) => {
                  dragEvent.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(dropEvent) => {
                  dropEvent.preventDefault();
                  setDragActive(false);
                  const dropped = dropEvent.dataTransfer.files?.[0];
                  if (dropped) setFile(dropped);
                }}
              >
                {file ? file.name : messages.events.dropzoneLabel}
              </div>
            </div>
          )}

          {contentType === "source" && (
            <TextField
              label={messages.events.sourceReferenceLabel}
              value={sourceReference}
              onChange={(inputEvent) => setSourceReference(inputEvent.target.value)}
              placeholder={messages.events.sourceReferencePlaceholder}
            />
          )}

          {contentType === "story" && (
            <div className="field">
              <label className="field-label" htmlFor="content-body">
                {messages.events.storyBodyLabel}
              </label>
              <textarea
                id="content-body"
                className="input"
                rows={3}
                value={body}
                onChange={(textareaEvent) => setBody(textareaEvent.target.value)}
                placeholder={messages.events.storyBodyPlaceholder}
              />
            </div>
          )}

          <div className="field">
            <label className="field-label" htmlFor="content-event">
              {messages.events.linkedEventLabel}
            </label>
            <select
              id="content-event"
              className="input"
              value={eventId}
              onChange={(selectEvent) => setEventId(selectEvent.target.value)}
            >
              {contentType !== "story" && (
                <option value="">{messages.events.noLinkedEventOption}</option>
              )}
              {events.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {status === "error" && (
            <p role="alert" className="status-msg status-error">
              {messages.events.addContentError}
            </p>
          )}

          <div className="modal-actions">
            <Button type="button" variant="ghost" onClick={onClose}>
              {messages.events.cancel}
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {messages.events.addContentSubmit}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
