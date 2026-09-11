import { getServerMessages } from "@/i18n/server";
import { SearchBox } from "@/features/search/SearchBox";

export default async function SearchPage() {
  const t = await getServerMessages();
  return (
    <section>
      <header className="page-header">
        <h1 className="page-title">{t.search.title}</h1>
      </header>
      <SearchBox />
    </section>
  );
}