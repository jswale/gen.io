"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { messages } from "@/i18n/messages";
import { ThemeToggle } from "./ThemeToggle";

const links = [
  { href: "/arbres", label: messages.nav.trees },
  { href: "/recherche", label: messages.nav.search },
  { href: "/sources", label: messages.nav.sources },
  { href: "/activite", label: messages.nav.activity },
  { href: "/parametres", label: messages.nav.settings },
];

export function NavBar() {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/v1/auth", { method: "DELETE" });
    router.push("/connexion");
    router.refresh();
  }

  return (
    <header className="app-header">
      <div className="app-header-inner">
        <nav aria-label="Navigation principale" className="nav-content">
          <Link href="/arbres" className="nav-brand">
            <span className="nav-brand-mark" aria-hidden="true">
              G
            </span>
            {messages.app.name}
          </Link>
          <ul className="nav-links">
            {links.map((link) => {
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
          <ThemeToggle />
          <button
            type="button"
            onClick={handleLogout}
            className="nav-logout"
            title={messages.auth.logout}
          >
            {messages.auth.logout}
          </button>
        </nav>
      </div>
    </header>
  );
}