"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { GitBranch, LogOut, Moon, Sun, User } from "lucide-react";
import { getMessages, type Locale } from "@/i18n/messages";
import { useTheme } from "./ThemeToggle";

type User = {
  displayName: string | null;
  email: string;
  avatarUrl?: string | null;
};

type NavBarProps = {
  user: User;
  locale?: Locale;
  version?: string;
};

function getInitials(displayName: string | null, email: string): string {
  if (displayName) {
    return displayName
      .split(" ")
      .map((w) => w[0] ?? "")
      .join("")
      .toUpperCase()
      .slice(0, 2);
  }
  return email.slice(0, 2).toUpperCase();
}

export function NavBar({ user, locale = "fr", version }: NavBarProps) {
  const messages = getMessages(locale);
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const { isDark, toggle } = useTheme();

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  async function handleLogout() {
    await fetch("/api/v1/auth", { method: "DELETE" });
    setMenuOpen(false);
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="app-header">
      <div className="app-header-inner">
        <nav aria-label="Navigation principale" className="nav-content">
          <Link href="/trees" className="nav-brand">
            <svg
              className="nav-brand-sprout"
              viewBox="0 0 24 24"
              width="22"
              height="22"
              aria-hidden="true"
              focusable="false"
            >
              <path className="nav-brand-stem" d="M12 22 C 12 17, 12 13, 12 10" />
              <path className="nav-brand-leaf" d="M12 13 C 7 13, 4 9, 4 4 C 9 4, 12 8, 12 13 Z" />
              <path className="nav-brand-leaf nav-brand-leaf-main" d="M12 10 C 12 5, 15 2, 20 2 C 20 7, 17 10, 12 10 Z" />
              <path className="nav-brand-root" d="M8 22 H 16" />
            </svg>
            <span className="nav-brand-name">
              <span className="nav-brand-initial" aria-hidden="true">
                {messages.app.name.charAt(0)}
              </span>
              <span aria-hidden="true">{messages.app.name.slice(1)}</span>
              <span className="visually-hidden">{messages.app.name}</span>
            </span>
          </Link>
          <ul className="nav-links">
            {[
              { href: "/trees", label: messages.nav.trees },
              { href: "/search", label: messages.nav.search },
            ].map((link) => {
              const active =
                pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={
                      active ? "nav-link nav-link-active" : "nav-link"
                    }
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="nav-actions">
          <div className="nav-user-menu" ref={userMenuRef}>
            <button
              type="button"
              className="nav-user"
              aria-label={user.displayName ?? user.email}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span className="nav-user-avatar" aria-hidden="true">
                {user.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.avatarUrl} alt="" />
                ) : (
                  getInitials(user.displayName, user.email)
                )}
              </span>
            </button>
            {menuOpen && (
              <div className="nav-user-dropdown" role="menu">
                <Link
                  href="/account"
                  role="menuitem"
                  className="nav-user-item"
                  onClick={() => setMenuOpen(false)}
                >
                  <span aria-hidden="true" className="nav-user-item-icon">
                    <User size={16} strokeWidth={2} />
                  </span>
                  {messages.account.title}
                </Link>
                <Link
                  href="/version"
                  role="menuitem"
                  className="nav-user-item"
                  onClick={() => setMenuOpen(false)}
                >
                  <span aria-hidden="true" className="nav-user-item-icon">
                    <GitBranch size={16} strokeWidth={2} />
                  </span>
                  {messages.version.menuLabel}
                  {version ? (
                    <small className="nav-user-item-meta">({version})</small>
                  ) : null}
                </Link>
                <div role="separator" className="nav-user-divider" />
                <button
                  type="button"
                  role="menuitem"
                  className="nav-user-item"
                  onClick={toggle}
                >
                  <span aria-hidden="true" className="nav-user-item-icon">
                    {isDark ? (
                      <Sun size={16} strokeWidth={2} />
                    ) : (
                      <Moon size={16} strokeWidth={2} />
                    )}
                  </span>
                  {isDark ? messages.theme.light : messages.theme.dark}
                </button>
                <div role="separator" className="nav-user-divider" />
                <button
                  type="button"
                  role="menuitem"
                  className="nav-user-item nav-user-item-danger"
                  onClick={handleLogout}
                >
                  <span aria-hidden="true" className="nav-user-item-icon">
                    <LogOut size={16} strokeWidth={2} />
                  </span>
                  {messages.auth.logout}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}