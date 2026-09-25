"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMessages } from "@/i18n/locale-context";
import { DeleteTreeButton } from "./DeleteTreeButton";

/** Menu « … » de la fiche d'un arbre (voir la maquette Racines) : regroupe
 * les actions secondaires — collaborateurs, import/export, suppression —
 * plutôt que de les étaler en boutons dans l'en-tête. */
export function TreeMoreMenu({
  treeId,
  treeName,
  base,
  canManageMembers,
  canDeleteTree,
}: {
  treeId: string;
  treeName: string;
  base: string;
  canManageMembers: boolean;
  canDeleteTree: boolean;
}) {
  const t = useMessages();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="nav-user-menu" ref={menuRef}>
      <button
        type="button"
        className="tree-more-trigger"
        aria-label={t.trees.moreActions}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        ⋯
      </button>
      {open && (
        <div className="nav-user-dropdown" role="menu">
          {canManageMembers && (
            <Link
              href={`${base}/admin`}
              role="menuitem"
              className="nav-user-item"
              onClick={() => setOpen(false)}
            >
              {t.trees.adminTitle}
            </Link>
          )}
          <Link
            href={`${base}/import-export`}
            role="menuitem"
            className="nav-user-item"
            onClick={() => setOpen(false)}
          >
            {t.importExport.title}
          </Link>
          {canDeleteTree && (
            <>
              <div role="separator" className="nav-user-divider" />
              <DeleteTreeButton treeId={treeId} treeName={treeName} trigger="menu-item" />
            </>
          )}
        </div>
      )}
    </div>
  );
}
