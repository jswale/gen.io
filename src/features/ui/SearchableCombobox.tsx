"use client";

import { useEffect, useId, useRef, useState } from "react";

export type ComboboxOption = { value: string; label: string };
export type ComboboxGroup = { label?: string; options: ComboboxOption[] };

/** Insensible aux accents pour que « evenement » retrouve « Événement ». */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** Champ de sélection avec recherche texte, groupé en sections optionnelles.
 * Utilisé pour le type de fait (courants / autres) et pour choisir une
 * personne (conjoint·e ou autre partie) dans un grand arbre. */
export function SearchableCombobox({
  id,
  value,
  onChange,
  groups,
  placeholder,
  noResultsText,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  groups: ComboboxGroup[];
  placeholder?: string;
  noResultsText: string;
}) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const listboxId = `${inputId}-listbox`;
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedLabel =
    groups.flatMap((group) => group.options).find((option) => option.value === value)?.label ?? "";

  // `query` ne porte que la recherche en cours ; tant que le menu est fermé,
  // le champ affiche le libellé sélectionné (dérivé, pas besoin de le
  // resynchroniser via un effet).
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState(0);
  const displayValue = open ? query : selectedLabel;

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(mouseEvent: MouseEvent) {
      if (!containerRef.current?.contains(mouseEvent.target as Node)) {
        setOpen(false);
        // Un champ vidé puis quitté sans choisir d'option efface la
        // sélection — sinon il n'y a aucun moyen de retirer une valeur déjà
        // choisie (pas d'option « aucun(e) » dans la liste).
        if (query.trim() === "") onChange("");
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open, query, onChange]);

  const normalizedQuery = normalize(query.trim());
  const filteredGroups = groups
    .map((group) => ({
      ...group,
      options: group.options.filter((option) => normalize(option.label).includes(normalizedQuery)),
    }))
    .filter((group) => group.options.length > 0);
  const flatOptions = filteredGroups.flatMap((group) => group.options);

  function select(optionValue: string) {
    onChange(optionValue);
    setOpen(false);
  }

  return (
    <div className="searchable-combobox" ref={containerRef}>
      <input
        id={inputId}
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-autocomplete="list"
        autoComplete="off"
        className="input"
        value={displayValue}
        placeholder={placeholder}
        onFocus={() => {
          // Vide la recherche à l'ouverture pour montrer la liste complète ;
          // un clic hors du champ restaure le libellé sélectionné.
          setQuery("");
          setOpen(true);
          setHighlighted(0);
        }}
        onChange={(inputEvent) => {
          setQuery(inputEvent.target.value);
          setOpen(true);
          setHighlighted(0);
        }}
        onKeyDown={(keyEvent) => {
          if (keyEvent.key === "ArrowDown") {
            keyEvent.preventDefault();
            setOpen(true);
            setHighlighted((index) => Math.min(index + 1, flatOptions.length - 1));
          } else if (keyEvent.key === "ArrowUp") {
            keyEvent.preventDefault();
            setHighlighted((index) => Math.max(index - 1, 0));
          } else if (keyEvent.key === "Enter") {
            keyEvent.preventDefault();
            const option = flatOptions[highlighted];
            if (option) select(option.value);
          } else if (keyEvent.key === "Escape") {
            setOpen(false);
            if (query.trim() === "") onChange("");
          }
        }}
      />

      {open && (
        <ul id={listboxId} role="listbox" className="searchable-combobox-menu">
          {flatOptions.length === 0 && (
            <li className="searchable-combobox-empty">{noResultsText}</li>
          )}
          {filteredGroups.map((group, groupIndex) => (
            <li key={group.label ?? groupIndex}>
              {group.label && <p className="searchable-combobox-group-label">{group.label}</p>}
              <ul>
                {group.options.map((option) => {
                  const index = flatOptions.indexOf(option);
                  return (
                    <li key={option.value}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={option.value === value}
                        className={
                          index === highlighted
                            ? "searchable-combobox-option searchable-combobox-option-highlighted"
                            : "searchable-combobox-option"
                        }
                        onMouseEnter={() => setHighlighted(index)}
                        onClick={() => select(option.value)}
                      >
                        {option.label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
