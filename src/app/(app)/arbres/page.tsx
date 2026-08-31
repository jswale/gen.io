import { prisma } from "@/lib/db/prisma";
import { messages } from "@/i18n/messages";
import { TreeList } from "@/features/trees/TreeList";
import { CreateTreeForm } from "@/features/trees/CreateTreeForm";

export const dynamic = "force-dynamic";

export default async function TreesPage() {
  const trees = await prisma.tree.findMany({
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, slug: true },
  });

  return (
    <section>
      <header className="page-header">
        <h1 className="page-title">{messages.trees.title}</h1>
        <p className="page-subtitle">{messages.trees.subtitle}</p>
      </header>
      <CreateTreeForm />
      <TreeList trees={trees} />
    </section>
  );
}