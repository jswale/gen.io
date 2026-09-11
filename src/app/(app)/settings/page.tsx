import { getServerMessages } from "@/i18n/server";
import { RgpdPanel } from "@/features/rgpd/RgpdPanel";

export default async function ParametresPage() {
  const t = await getServerMessages();
  return (
    <section>
      <header className="page-header">
        <h1 className="page-title">{t.rgpd.title}</h1>
      </header>
      <RgpdPanel />
    </section>
  );
}