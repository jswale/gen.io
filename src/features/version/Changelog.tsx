import type { ReactNode } from "react";
import { RefreshCw, Sparkles, Trash2, Wrench, type LucideIcon } from "lucide-react";

type Block =
  | { kind: "h2" | "h3"; text: string }
  | { kind: "p"; text: string }
  | { kind: "ul"; items: string[] };

/** Parse le sous-ensemble Markdown utilisé par CHANGELOG.md (titres ##/###, listes, paragraphes). */
export function parseChangelog(source: string): Block[] {
  const blocks: Block[] = [];
  let list: string[] | null = null;
  let paragraph: string[] = [];

  const flush = () => {
    if (list) blocks.push({ kind: "ul", items: list });
    if (paragraph.length) blocks.push({ kind: "p", text: paragraph.join(" ") });
    list = null;
    paragraph = [];
  };

  for (const line of source.split(/\r?\n/)) {
    const heading = /^(##|###)\s+(.*)$/.exec(line);
    const bullet = /^\s*-\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      blocks.push({ kind: heading[1] === "##" ? "h2" : "h3", text: heading[2] });
    } else if (bullet) {
      if (paragraph.length) flush();
      (list ??= []).push(bullet[1]);
    } else if (line.trim() === "") {
      flush();
    } else if (list && /^\s+/.test(line)) {
      list[list.length - 1] += ` ${line.trim()}`;
    } else if (!line.startsWith("# ")) {
      if (list) flush();
      paragraph.push(line.trim());
    }
  }
  flush();
  return blocks;
}

function renderInline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return <code key={i}>{part.slice(1, -1)}</code>;
    }
    return part;
  });
}

type Release = { title: string; blocks: Block[] };

function splitReleases(blocks: Block[]): Release[] {
  const releases: Release[] = [];
  for (const block of blocks) {
    if (block.kind === "h2") releases.push({ title: block.text, blocks: [] });
    else releases.at(-1)?.blocks.push(block);
  }
  return releases;
}

const SECTION_KINDS: Record<string, { className: string; Icon: LucideIcon }> = {
  "Ajouté": { className: "added", Icon: Sparkles },
  "Modifié": { className: "changed", Icon: RefreshCw },
  "Corrigé": { className: "fixed", Icon: Wrench },
  "Retiré": { className: "removed", Icon: Trash2 },
};

function ReleaseTitle({ title }: { title: string }) {
  const match = /^\[([^\]]+)\](?:\s+—\s+(.*))?$/.exec(title);
  if (!match) return <h2>{renderInline(title)}</h2>;
  const [, version, date] = match;
  const isNumber = /^\d/.test(version);
  return (
    <h2>
      <span className={isNumber ? "changelog-version" : "changelog-version changelog-version-next"}>
        {isNumber ? `v${version}` : version}
      </span>
      {date ? <time className="changelog-date">{date}</time> : null}
    </h2>
  );
}

export function Changelog({ source }: { source: string }) {
  const releases = splitReleases(parseChangelog(source));
  return (
    <div className="changelog" data-testid="changelog">
      {releases.map((release) => (
        <article key={release.title} className="changelog-release">
          <ReleaseTitle title={release.title} />
          {release.blocks.map((block, i) => {
            switch (block.kind) {
              case "h3": {
                const kind = SECTION_KINDS[block.text];
                return (
                  <h3
                    key={i}
                    className={kind ? `changelog-section changelog-section-${kind.className}` : "changelog-section"}
                  >
                    {kind ? <kind.Icon size={16} strokeWidth={2} aria-hidden="true" /> : null}
                    {renderInline(block.text)}
                  </h3>
                );
              }
              case "p":
                return <p key={i}>{renderInline(block.text)}</p>;
              case "ul":
                return (
                  <ul key={i}>
                    {block.items.map((item, j) => (
                      <li key={j}>{renderInline(item)}</li>
                    ))}
                  </ul>
                );
              default:
                return null;
            }
          })}
        </article>
      ))}
    </div>
  );
}
