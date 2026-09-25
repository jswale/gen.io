"use client";

// Nom de l'arbre affiché à gauche de la toolbar (voir `GenealogyTreeLoader`),
// avant le compteur de personnes : cliquer dessus ouvre un menu déroulant
// listant les autres arbres de l'utilisateur (mêmes données que
// `TreesPage` — `GET /api/v1/trees`, chargées seulement à l'ouverture du
// menu) pour y naviguer directement sans repasser par la liste des arbres.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { messages } from "@/i18n/messages";

type TreeOption = { id: string; name: string; slug: string };

export function GenealogyTreeSwitcher({
  currentTreeId,
  currentTreeName,
}: {
  currentTreeId: string;
  currentTreeName: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [trees, setTrees] = useState<TreeOption[] | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function handleToggle() {
    setOpen((value) => !value);
    if (trees === null) {
      fetch("/api/v1/trees")
        .then((response) => (response.ok ? response.json() : null))
        .then((body: { trees: TreeOption[] } | null) => setTrees(body?.trees ?? []))
        .catch(() => setTrees([]));
    }
  }

  function handleSelect(tree: TreeOption) {
    setOpen(false);
    if (tree.id !== currentTreeId) router.push(`/trees/${tree.slug}/tree`);
  }

  return (
    <div className="genealogy-tree-switcher" ref={containerRef}>
      <button
        type="button"
        className="genealogy-tree-switcher-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        data-testid="genealogy-tree-switcher"
        onClick={handleToggle}
      >
        <span className="genealogy-tree-switcher-name">{currentTreeName}</span>
        <ChevronDown aria-hidden="true" size={14} />
      </button>
      {open && (
        <ul className="genealogy-tree-switcher-menu" role="listbox" data-testid="genealogy-tree-switcher-menu">
          {trees === null && (
            <li className="genealogy-tree-switcher-empty">{messages.trees.genealogyTreeSwitcherLoading}</li>
          )}
          {trees?.length === 0 && (
            <li className="genealogy-tree-switcher-empty">{messages.trees.genealogyTreeSwitcherEmpty}</li>
          )}
          {trees?.map((tree) => (
            <li key={tree.id}>
              <button
                type="button"
                role="option"
                aria-selected={tree.id === currentTreeId}
                className={`genealogy-tree-switcher-option${
                  tree.id === currentTreeId ? " genealogy-tree-switcher-option-selected" : ""
                }`}
                onClick={() => handleSelect(tree)}
              >
                {tree.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
