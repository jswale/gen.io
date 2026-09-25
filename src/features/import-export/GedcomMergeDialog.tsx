"use client";

// Entrée « Fusion GEDCOM » de la page Administration : ouvre l'import du
// fichier dans une popup plutôt que de quitter la page. Une fois le fichier
// envoyé, `GedcomMergeUpload` redirige vers l'écran de comparaison.

import { useEffect, useId, useState } from "react";
import { X } from "lucide-react";
import { useMessages } from "@/i18n/locale-context";
import { Button } from "@/features/ui/Button";
import { GedcomMergeUpload } from "./GedcomMergeUpload";

export function GedcomMergeDialog({
  treeId,
  treeSlug,
  treeName,
}: {
  treeId: string;
  treeSlug: string;
  treeName: string;
}) {
  const t = useMessages();
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const introId = useId();

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} data-testid="open-gedcom-merge">
        {t.gedcomMerge.navEntryAction}
      </Button>

      {open && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div
            className="modal gedcom-merge-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={introId}
          >
            <div className="gedcom-merge-modal-head">
              <h3 id={titleId} className="modal-title">
                {t.gedcomMerge.uploadTitle}
              </h3>
              <button
                type="button"
                className="gedcom-merge-modal-close"
                aria-label={t.treeNew.cancel}
                onClick={() => setOpen(false)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <p id={introId} className="modal-body">
              {t.gedcomMerge.uploadIntro.replace("{treeName}", treeName)}
            </p>
            <GedcomMergeUpload treeId={treeId} treeSlug={treeSlug} treeName={treeName} inDialog />
          </div>
        </div>
      )}
    </>
  );
}
