"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { messages } from "@/i18n/messages";
import { Button } from "@/features/ui/Button";

export type ChipKind = "photo" | "document" | "source" | "story" | "place";

type Status = "idle" | "error";

export function ChronologyChip({
  kind,
  id,
  typeLabel,
  text,
  href,
  storyTitle,
  storyBody,
  canEdit,
  tooltip,
}: {
  kind: ChipKind;
  id: string;
  typeLabel: string;
  text: string;
  href?: string;
  storyTitle?: string;
  storyBody?: string;
  canEdit: boolean;
  /** Texte complet affiché au survol, quand `text` est une forme condensée
   * (ex. le nom d'un lieu simplifié « ville, pays »). */
  tooltip?: string;
}) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [title, setTitle] = useState(kind === "story" ? storyTitle ?? "" : text);
  const [body, setBody] = useState(storyBody ?? "");
  const [status, setStatus] = useState<Status>("idle");
  const wrapRef = useRef<HTMLSpanElement>(null);

  function closeMenu() {
    setMenuOpen(false);
    setConfirmingDelete(false);
    setStatus("idle");
  }

  useEffect(() => {
    if (!menuOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        closeMenu();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuOpen]);

  function endpointFor(kindValue: ChipKind) {
    if (kindValue === "photo" || kindValue === "document") return `/api/v1/media/${id}`;
    if (kindValue === "source") return `/api/v1/assertions/${id}`;
    return `/api/v1/stories/${id}`;
  }

  async function handleSave() {
    const payload =
      kind === "photo" || kind === "document"
        ? { title: title.trim() }
        : kind === "source"
          ? { value: title.trim() }
          : { title: title.trim(), body: body.trim() };

    const response = await fetch(endpointFor(kind), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (response.ok) {
      router.refresh();
      closeMenu();
    } else {
      setStatus("error");
    }
  }

  async function handleDelete() {
    const response = await fetch(endpointFor(kind), { method: "DELETE" });
    if (response.ok) {
      router.refresh();
      closeMenu();
    } else {
      setStatus("error");
    }
  }

  const chipContent = `${typeLabel} · ${text}`;
  const isLink = (kind === "photo" || kind === "document") && href;

  return (
    <span className="person-chronology-chip-wrap" ref={wrapRef}>
      {isLink ? (
        <a className="person-chronology-chip" href={href} target="_blank" rel="noreferrer">
          {chipContent}
        </a>
      ) : kind === "story" ? (
        <details className="person-chronology-chip person-chronology-story">
          <summary>
            {messages.events.contentTypeStory} · {storyTitle || text}
          </summary>
          <p>{storyBody}</p>
        </details>
      ) : (
        <span className="person-chronology-chip" title={tooltip}>
          {chipContent}
        </span>
      )}

      {canEdit && (
        <>
          <button
            type="button"
            className="person-chronology-chip-edit"
            aria-label={messages.events.editContentLabel}
            onClick={() => setMenuOpen((value) => !value)}
          >
            <Pencil size={11} aria-hidden="true" />
          </button>

          {menuOpen && (
            <div className="person-chronology-chip-popup" role="dialog" aria-label={messages.events.editContentLabel}>
              {kind === "story" ? (
                <>
                  <input
                    className="input"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder={messages.events.contentTitlePlaceholder}
                  />
                  <textarea
                    className="input"
                    rows={3}
                    value={body}
                    onChange={(event) => setBody(event.target.value)}
                  />
                </>
              ) : (
                <input
                  className="input"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
              )}

              {status === "error" && (
                <p role="alert" className="status-msg status-error">
                  {messages.events.editContentError}
                </p>
              )}

              {confirmingDelete ? (
                <>
                  <p className="person-chronology-chip-popup-confirm">
                    {messages.events.deleteContentConfirm}
                  </p>
                  <div className="person-chronology-chip-popup-actions">
                    <Button variant="ghost" onClick={() => setConfirmingDelete(false)}>
                      {messages.events.cancel}
                    </Button>
                    <Button variant="danger" onClick={handleDelete}>
                      {messages.events.deleteContentSubmit}
                    </Button>
                  </div>
                </>
              ) : (
                <div className="person-chronology-chip-popup-actions">
                  <Button variant="danger-soft" onClick={() => setConfirmingDelete(true)}>
                    {messages.events.deleteContentSubmit}
                  </Button>
                  <Button onClick={handleSave}>{messages.events.saveContentSubmit}</Button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </span>
  );
}
