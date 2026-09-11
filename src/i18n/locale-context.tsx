"use client";

import {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { getMessages, type Locale, type Messages } from "./messages";

/**
 * Fournit la locale active (persistée en base) à toute l'interface (client).
 * Le layout authentifié injecte la locale via <LocaleProvider locale={...}>.
 */

type LocaleContextValue = {
  locale: Locale;
  t: Messages;
  setLocale: (locale: Locale) => void;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  const value = useMemo<LocaleContextValue>(
    () => ({ locale, t: getMessages(locale), setLocale: () => {} }),
    [locale],
  );
  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error("useLocale doit être utilisé sous <LocaleProvider>.");
  }
  return ctx;
}

export function useMessages(): Messages {
  return useLocale().t;
}