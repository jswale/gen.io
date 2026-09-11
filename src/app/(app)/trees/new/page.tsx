import { getServerMessages } from "@/i18n/server";
import { NewTreeWizard } from "@/features/trees/NewTreeWizard";

export const dynamic = "force-dynamic";

export default async function NewTreePage() {
  const t = await getServerMessages();
  return (
    <section>
      <header className="page-header">
        <h1 className="page-title">{t.treeNew.title}</h1>
        <p className="page-subtitle">{t.treeNew.subtitle}</p>
      </header>
      <NewTreeWizard />
    </section>
  );
}