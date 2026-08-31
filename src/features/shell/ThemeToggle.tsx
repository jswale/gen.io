"use client";

import { useLayoutEffect, useState } from "react";
import { messages } from "@/i18n/messages";

const STORAGE_KEY = "theme";

function readTheme(): "light" | "dark" {
  if (typeof localStorage === "undefined") return "light";
  return localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light";
}

function applyTheme(theme: "light" | "dark") {
  document.documentElement.setAttribute("data-theme", theme);
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // stockage indisponible : le thème reste appliqué pour la session
  }
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<"light" | "dark">(readTheme);

  // Réapplique après que React efface l'attribut au remontage StrictMode
  // (dev). Sans effet en production, où le script inline a déjà agi.
  useLayoutEffect(() => {
    const stored = readTheme();
    document.documentElement.setAttribute("data-theme", stored);
  }, []);

  function toggleTheme() {
    const next: "light" | "dark" = theme === "dark" ? "light" : "dark";
    applyTheme(next);
    setTheme(next);
  }

  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-pressed={isDark}
      aria-label={
        isDark ? messages.theme.toLight : messages.theme.toDark
      }
      title={isDark ? messages.theme.toLight : messages.theme.toDark}
      className="theme-toggle"
    >
      <span aria-hidden="true" className="theme-toggle-icon">
        {isDark ? "☀" : "☾"}
      </span>
      <span className="theme-toggle-label">
        {isDark ? messages.theme.light : messages.theme.dark}
      </span>
    </button>
  );
}