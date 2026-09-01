import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/security/guard";
import { PERMISSIONS } from "@/lib/domain/permissions/permissions";
import { parseName } from "@/lib/domain/names/persist";
import { serializeCsvPersons, serializeJson, toGedcom, type ExportPerson } from "@/lib/domain/import-export/serialize";

export async function GET(request: NextRequest) {
  const treeId = request.nextUrl.searchParams.get("treeId");
  const format = request.nextUrl.searchParams.get("format") ?? "json";
  if (!treeId) {
    return NextResponse.json({ error: "treeId requis." }, { status: 400 });
  }
  const auth = await requirePermission(request, treeId, PERMISSIONS.EXPORT);
  if (auth instanceof NextResponse) return auth;

  const tree = await prisma.tree.findUnique({ where: { id: treeId } });
  if (!tree) {
    return NextResponse.json({ error: "Arbre introuvable." }, { status: 404 });
  }

  const persons = await prisma.person.findMany({
    where: { memberships: { some: { treeId } } },
    include: { memberships: { select: { treeId: true } } },
  });

  const exportPersons: ExportPerson[] = persons.map((person) => {
    const name = parseName(person.name);
    return {
      id: person.id,
      slug: person.slug,
      givenNames: name.givenNames,
      surnameParts: name.surnameParts,
      displayForm: name.displayForm,
      treeIds: person.memberships.map((m) => m.treeId),
    };
  });

  if (format === "csv") {
    return new NextResponse(serializeCsvPersons(exportPersons), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="export.csv"`,
      },
    });
  }

  if (format === "gedcom") {
    const { content } = toGedcom({
      trees: [{ id: tree.id, name: tree.name, slug: tree.slug }],
      persons: exportPersons,
    });
    return new NextResponse(content, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="export.ged"`,
      },
    });
  }

  const payload = {
    tree: { id: tree.id, name: tree.name, slug: tree.slug },
    persons: exportPersons,
  };
  return new NextResponse(serializeJson(payload), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="export.json"`,
    },
  });
}