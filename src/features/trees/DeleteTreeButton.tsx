"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMessages } from "@/i18n/locale-context";
import { Button } from "@/features/ui/Button";

// Suppression définitive d'un arbre depuis sa fiche de détail : l'arbre et
// ses données sont détruits, puis retour à la liste des arbres.
export function DeleteTreeButton({
  treeId,
  treeName,
  trigger = "button",
}: {
  treeId: string;
  treeName: string;
  /** "button" : bouton danger autonome. "menu-item" : ligne de menu (même
   * style que les autres entrées du menu déroulant « … »). */
  trigger?: "button" | "menu-item";
}) {
  const router = useRouter();
  const t = useMessages();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(false);

  async function handleDelete() {
    setDeleting(true);
    setError(false);
    const response = await fetch(`/api/v1/trees/${treeId}`, {
      method: "DELETE",
    });
    if (response.ok) {
      setDeleting(false);
      router.replace("/trees");
    } else {
      setError(true);
      setDeleting(false);
    }
  }

  return (
    <>
      {trigger === "menu-item" ? (
        <button
          type="button"
          role="menuitem"
          className="nav-user-item nav-user-item-danger"
          data-testid="delete-tree"
          onClick={() => setConfirming(true)}
        >
          {t.trees.delete}
        </button>
      ) : (
        <Button
          variant="danger"
          className="danger-button"
          data-testid="delete-tree"
          onClick={() => setConfirming(true)}
        >
          {t.trees.delete}
        </Button>
      )}

      {confirming && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !deleting) setConfirming(false);
          }}
        >
          <div className="modal" role="dialog" aria-modal="true">
            <h3 className="modal-title">{t.trees.deleteConfirm}</h3>
            <p className="modal-body">{treeName}</p>
            <div className="modal-actions">
              <Button
                variant="ghost"
                onClick={() => setConfirming(false)}
                disabled={deleting}
              >
                {t.treeNew.cancel}
              </Button>
              <Button
                variant="danger"
                onClick={handleDelete}
                disabled={deleting}
                data-testid="confirm-delete-tree"
              >
                {t.trees.confirmDelete}
              </Button>
            </div>
            {error && (
              <p role="alert" className="status-msg status-error">
                {t.trees.error}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}