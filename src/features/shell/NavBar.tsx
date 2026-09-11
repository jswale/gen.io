"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { Bell } from "lucide-react";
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

export function NavBar({ user, locale = "fr" }: NavBarProps) {
  const messages = getMessages(locale);
  const pathname = usePathname();
  const router = useRouter();
  const [unreadCount, setUnreadCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const { isDark, toggle } = useTheme();

  useEffect(() => {
    fetch("/api/v1/notifications/count")
      .then((r) => r.json())
      .then((body: { unreadCount: number }) => setUnreadCount(body.unreadCount))
      .catch(() => setUnreadCount(0));
  }, []);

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
            {messages.app.name}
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
          <Link href="/activity" className="nav-notification" title={messages.collaboration.notificationsTitle} aria-label={messages.collaboration.notificationsTitle}>
            <span aria-hidden="true" className="nav-notification-bell">
              <Bell size={18} strokeWidth={2} />
            </span>
            {unreadCount > 0 && (
              <span className="nav-notification-badge" aria-label={`${unreadCount} notification(s) non lue(s)`}>
                {unreadCount}
              </span>
            )}
          </Link>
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
                  {messages.account.title}
                </Link>
                <div role="separator" className="nav-user-divider" />
                <button
                  type="button"
                  role="menuitem"
                  className="nav-user-item"
                  onClick={toggle}
                >
                  <span aria-hidden="true" className="nav-user-item-icon">
                    {isDark ? "☀" : "☾"}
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