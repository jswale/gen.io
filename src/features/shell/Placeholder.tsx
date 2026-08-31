import { messages } from "@/i18n/messages";
import { Badge } from "@/features/ui/Badge";

export function Placeholder() {
  return (
    <section>
      <header className="page-header">
        <h1 className="page-title">{messages.placeholder.title}</h1>
        <p className="page-subtitle">{messages.placeholder.body}</p>
        <Badge>{messages.placeholder.badge}</Badge>
      </header>
    </section>
  );
}