"use client";

// Sous-menu affiché sous la toolbar de la page Arbre (`GenealogyTreeLoader`)
// ET, en plus de `TreeTabs`, sur toutes les autres pages de la section
// arbre (`(overview)/layout.tsx`) — demande utilisateur : les deux mêmes
// menus partout, comme sur la page Arbre (toolbar + ce sous-menu). Reprend
// exactement les mêmes 8 liens que `TreeTabs`.
//
// N'affiche que l'icône pour les liens inactifs — demande utilisateur : au
// survol/focus, `.genealogy-submenu-tooltip` (masqué par défaut) apparaît à
// droite de l'icône via CSS pur (`:hover`/`:focus-visible`), pas l'infobulle
// native du navigateur (`title`, mal positionnée et non stylable). Le nom
// de la section reste malgré tout le nom accessible du lien (`aria-label`),
// pour les lecteurs d'écran. La section courante, elle, affiche son nom en
// permanence à côté de son icône (`.genealogy-submenu-current-label`) plutôt
// que de dépendre du survol — demande utilisateur.
//
// L'onglet actif se déduit du chemin courant plutôt que d'être passé par
// l'appelant : le même composant est monté sans changer d'instance React
// pendant la navigation entre pages de l'arbre, donc `usePathname` reste la
// seule source fiable.

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Clock, Eye, GitBranch, Image as ImageIcon, MapPin, UserCog, Users } from "lucide-react";
import { messages } from "@/i18n/messages";

export function GenealogySubmenu({
  treeSlug,
  canManageMembers = false,
}: {
  treeSlug: string;
  canManageMembers?: boolean;
}) {
  const pathname = usePathname();
  const base = `/trees/${treeSlug}`;
  const items: Array<{
    key: string;
    href: string;
    label: string;
    icon: ReactNode;
  }> = [
    {
      key: "overview",
      href: base,
      label: messages.trees.overviewTitle,
      icon: <Eye size={16} aria-hidden="true" />,
    },
    {
      key: "tree",
      href: `${base}/tree`,
      label: messages.trees.genealogyTitle,
      icon: <GitBranch size={16} aria-hidden="true" />,
    },
    {
      key: "persons",
      href: `${base}/people`,
      label: messages.trees.personsTitle,
      icon: <Users size={16} aria-hidden="true" />,
    },
    {
      key: "timeline",
      href: `${base}/timeline`,
      label: messages.events.timelineTitle,
      icon: <Clock size={16} aria-hidden="true" />,
    },
    {
      key: "media",
      href: `${base}/media`,
      label: messages.trees.mediaTitle,
      icon: <ImageIcon size={16} aria-hidden="true" />,
    },
    {
      key: "places",
      href: `${base}/places`,
      label: messages.trees.placesTitle,
      icon: <MapPin size={16} aria-hidden="true" />,
    },
    {
      key: "sources",
      href: `${base}/sources`,
      label: messages.sources.treeSourcesTitle,
      icon: <BookOpen size={16} aria-hidden="true" />,
    },
    ...(canManageMembers
      ? [
          {
            key: "admin",
            href: `${base}/admin`,
            label: messages.trees.adminTitle,
            icon: <UserCog size={16} aria-hidden="true" />,
          },
        ]
      : []),
  ];

  return (
    <nav className="genealogy-submenu" aria-label={messages.trees.genealogyTitle}>
      {items.map((item) =>
        pathname === item.href ? (
          <span
            key={item.key}
            className="genealogy-submenu-item genealogy-submenu-item-active"
            aria-current="page"
          >
            {item.icon}
            <span className="genealogy-submenu-current-label">{item.label}</span>
          </span>
        ) : (
          <Link
            key={item.key}
            className="genealogy-submenu-item"
            href={item.href}
            aria-label={item.label}
          >
            {item.icon}
            <span className="genealogy-submenu-tooltip" aria-hidden="true">
              {item.label}
            </span>
          </Link>
        ),
      )}
    </nav>
  );
}
