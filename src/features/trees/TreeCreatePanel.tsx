"use client";

import { useState } from "react";
import Link from "next/link";
import { useMessages } from "@/i18n/locale-context";
import { GedcomImport } from "@/features/import-export/GedcomImport";

/** Boutons « Importer un arbre » / « + Créer un arbre » de la page Arbres,
 * dans l'en-tête (voir la maquette Racines). L'import s'ouvre en popup ;
 * la création renvoie vers l'assistant (`/trees/new`, sélection de la
 * personne souche puis de ses parents). */
export function TreeCreatePanel() {
  const t = useMessages();
  const [importOpen, setImportOpen] = useState(false);

  return (
    <>
      <div className="page-header-actions">
        <button
          type="button"
          className="btn btn-outline"
          data-testid="open-import"
          onClick={() => setImportOpen((open) => !open)}
        >
          {t.importExport.ctaButton}
        </button>
        <Link href="/trees/new" className="btn btn-primary" data-testid="open-create-tree">
          + {t.trees.create}
        </Link>
      </div>
      {importOpen && <GedcomImport onClose={() => setImportOpen(false)} />}
    </>
  );
}
