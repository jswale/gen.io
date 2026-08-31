import { prisma } from "@/lib/db/prisma";
import { messages } from "@/i18n/messages";
import { TreeList } from "@/features/trees/TreeList";
import { CreateTreeForm } from "@/features/trees/CreateTreeForm";
import { TrashList } from "@/features/trees/TrashList";

export const dynamic = "force-dynamic";

export default async function TreesPage() {
  const [trees, trash] = await Promise.all([
    prisma.tree.findMany({
      where: { status: { not: "DELETED" } },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, slug: true },
    }),
    prisma.tree.findMany({
      where: { status: "DELETED" },
      orderBy: { deletedAt: "desc" },
      select: { id: true, name: true, deletedAt: true },
    }),
  ]);

  return (
    <section>
      <header className="page-header">
        <h1 className="page-title">{messages.trees.title}</h1>
        <p className="page-subtitle">{messages.trees.subtitle}</p>
      </header>
      <CreateTreeForm />
      <TreeList trees={trees} />

      <h2 className="section-title">{messages.trees.trashTitle}</h2>
      <TrashList
        items={trash.map((tree) => ({
          id: tree.id,
          name: tree.name,
          deletedAt: tree.deletedAt?.toISOString() ?? null,
        }))}
      />
    </section>
  );
}