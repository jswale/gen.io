import { messages } from "@/i18n/messages";
import { RgpdPanel } from "@/features/rgpd/RgpdPanel";

export default function ParametresPage() {
  return (
    <section>
      <header className="page-header">
        <h1 className="page-title">{messages.rgpd.title}</h1>
      </header>
      <RgpdPanel />
    </section>
  );
}