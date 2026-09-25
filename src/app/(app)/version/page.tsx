import { readFile } from "node:fs/promises";
import path from "node:path";
import { getServerMessages } from "@/i18n/server";
import { Changelog } from "@/features/version/Changelog";

export default async function VersionPage() {
  const t = await getServerMessages();
  const source = await readFile(path.join(process.cwd(), "CHANGELOG.md"), "utf-8").catch(
    () => null,
  );

  return (
    <section>
      <header className="page-header">
        <h1 className="page-title">{t.version.title}</h1>
        <p className="page-subtitle">{t.version.subtitle}</p>
      </header>
      {source ? <Changelog source={source} /> : <p>{t.version.unavailable}</p>}
    </section>
  );
}
