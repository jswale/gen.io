"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import { messages } from "@/i18n/messages";

const STORAGE_KEY = "theme";
const THEME_EVENT = "theme-change";

type Theme = "light" | "dark";

function readStoredTheme(): Theme {
  if (typeof localStorage === "undefined") return "light";
  return localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light";
}

function applyTheme(theme: Theme) {
  document.documentElement.setAttribute("data-theme", theme);
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // stockage indisponible : le thème reste appliqué pour la session
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

/**
 * Hook partagé pour lire et basculer le thème clair/sombre (persisté dans
 * localStorage). Utilisé par le menu utilisateur (NavBar) et le bouton autonome.
 */
export function useTheme(): {
  theme: Theme;
  isDark: boolean;
  toggle: () => void;
  setTheme: (theme: Theme) => void;
} {
  const theme = useSyncExternalStore(
    subscribe,
    readStoredTheme,
    (): Theme => "light",
  );

  // Le script inline pose l'attribut avant le premier paint ; le remontage
  // StrictMode en dev l'efface, on le réapplique ici depuis la source de vérité.
  useLayoutEffect(() => {
    document.documentElement.setAttribute("data-theme", readStoredTheme());
  }, []);

  const isDark = theme === "dark";

  return {
    theme,
    isDark,
    toggle: () => applyTheme(isDark ? "light" : "dark"),
    setTheme: (next: Theme) => applyTheme(next),
  };
}

function subscribe(callback: () => void) {
  window.addEventListener(THEME_EVENT, callback);
  return () => window.removeEventListener(THEME_EVENT, callback);
}

export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={isDark}
      aria-label={isDark ? messages.theme.toLight : messages.theme.toDark}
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