import { messages } from "@/i18n/messages";
import { SearchBox } from "@/features/search/SearchBox";

export default function SearchPage() {
  return (
    <section>
      <header className="page-header">
        <h1 className="page-title">{messages.search.title}</h1>
      </header>
      <SearchBox />
    </section>
  );
}