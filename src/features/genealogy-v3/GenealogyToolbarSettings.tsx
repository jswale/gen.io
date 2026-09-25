"use client";

// Bouton roue dentelée à l'extrémité droite de la toolbar (voir
// `GenealogyTreeLoader`) : ouvre un menu déroulant contenant un seul
// réglage pour l'instant — au clic sur une personne dans l'arbre, ouvrir la
// fenêtre pop-up existante (`PersonPopup`) ou le panneau latéral
// (`GenealogyPersonPanel`) — demande utilisateur, reprend le toggle à deux
// boutons de la maquette de handoff `panneau-lateral-personne.html`
// (`.tree-toolbar__btn`).

import { useEffect, useRef, useState } from "react";
import { Settings } from "lucide-react";
import { messages } from "@/i18n/messages";

export type PersonClickMode = "popup" | "panel";

export function GenealogyToolbarSettings({
  mode,
  onChange,
}: {
  mode: PersonClickMode;
  onChange: (mode: PersonClickMode) => void;
}) {
  const [open, setOpen] = useState(false);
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

  return (
    <div className="genealogy-settings" ref={containerRef}>
      <button
        type="button"
        className="genealogy-settings-trigger"
        aria-label={messages.trees.genealogySettingsTitle}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Settings size={16} aria-hidden="true" />
      </button>
      {open && (
        <div className="genealogy-settings-menu" data-testid="genealogy-settings-menu">
          <span className="genealogy-settings-menu-label">
            {messages.trees.genealogyClickModeLabel}
          </span>
          <div
            className="genealogy-settings-toggle"
            role="group"
            aria-label={messages.trees.genealogyClickModeLabel}
          >
            <button
              type="button"
              className={`genealogy-settings-toggle-btn${
                mode === "popup" ? " genealogy-settings-toggle-btn--active" : ""
              }`}
              aria-pressed={mode === "popup"}
              onClick={() => onChange("popup")}
            >
              {messages.trees.genealogyClickModePopup}
            </button>
            <button
              type="button"
              className={`genealogy-settings-toggle-btn${
                mode === "panel" ? " genealogy-settings-toggle-btn--active" : ""
              }`}
              aria-pressed={mode === "panel"}
              onClick={() => onChange("panel")}
            >
              {messages.trees.genealogyClickModePanel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
