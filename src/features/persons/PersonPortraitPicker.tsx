"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Pencil } from "lucide-react";
import { messages } from "@/i18n/messages";
import { Button } from "@/features/ui/Button";

export type PortraitPhoto = { id: string; title?: string };

/** Photo de profil de la fiche personne : un choix explicite (téléverser une
 * nouvelle photo, ou en réutiliser une déjà ajoutée sur un fait) — jamais
 * déduit automatiquement de la première photo trouvée. */
export function PersonPortraitPicker({
  treeId,
  personId,
  displayName,
  portraitId,
  photos,
  canEdit,
}: {
  treeId: string;
  personId: string;
  displayName: string;
  portraitId?: string;
  photos: PortraitPhoto[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<"idle" | "error">("idle");

  async function setPortrait(mediaId: string | null) {
    setSubmitting(true);
    setStatus("idle");
    const response = await fetch(`/api/v1/persons/${personId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ portraitMediaId: mediaId }),
    });
    if (response.ok) {
      router.refresh();
      setOpen(false);
    } else {
      setStatus("error");
    }
    setSubmitting(false);
  }

  async function handleUpload(file: File) {
    setSubmitting(true);
    setStatus("idle");
    const form = new FormData();
    form.set("treeId", treeId);
    form.set("personId", personId);
    form.set("file", file);
    const response = await fetch("/api/v1/media", { method: "POST", body: form });
    if (!response.ok) {
      setStatus("error");
      setSubmitting(false);
      return;
    }
    const data = await response.json();
    await setPortrait(data.media.id);
  }

  return (
    <div className="person-summary-photo-frame">
      <div className="person-summary-photo">
        {portraitId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/v1/media/${portraitId}`} alt={displayName} />
        ) : (
          <span className="person-summary-photo-placeholder">
            <Camera aria-hidden="true" size={14} />
            {messages.persons.photoPlaceholder}
          </span>
        )}
      </div>

      {canEdit && (
        <>
          <button
            type="button"
            className="person-summary-photo-edit"
            aria-label={messages.persons.changePhotoAction}
            title={messages.persons.changePhotoAction}
            onClick={() => setOpen(true)}
          >
            <Pencil size={12} aria-hidden="true" />
          </button>

          {open && (
            <div
              className="modal-backdrop"
              role="presentation"
              onMouseDown={(mouseEvent) => {
                if (mouseEvent.target === mouseEvent.currentTarget) setOpen(false);
              }}
            >
              <div className="modal" role="dialog" aria-modal="true" data-testid="person-portrait-picker">
                <h3 className="event-content-modal-title">{messages.persons.changePhotoAction}</h3>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(inputEvent) => {
                    const file = inputEvent.target.files?.[0];
                    if (file) handleUpload(file);
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={submitting}
                >
                  {messages.persons.uploadNewPhotoAction}
                </Button>

                {photos.length > 0 && (
                  <>
                    <p className="field-label">{messages.persons.chooseExistingPhotoLabel}</p>
                    <div className="person-portrait-picker-grid">
                      {photos.map((photo) => (
                        <button
                          key={photo.id}
                          type="button"
                          className="person-portrait-picker-thumb"
                          onClick={() => setPortrait(photo.id)}
                          disabled={submitting}
                          aria-label={photo.title ?? messages.events.contentTypePhoto}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`/api/v1/media/${photo.id}`} alt={photo.title ?? ""} />
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {portraitId && (
                  <button
                    type="button"
                    className="person-chronology-add-link"
                    onClick={() => setPortrait(null)}
                    disabled={submitting}
                  >
                    {messages.persons.removePhotoAction}
                  </button>
                )}

                {status === "error" && (
                  <p role="alert" className="status-msg status-error">
                    {messages.persons.photoError}
                  </p>
                )}

                <div className="modal-actions">
                  <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                    {messages.events.cancel}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
