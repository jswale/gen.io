import { permanentRedirect } from "next/navigation";

// Ancienne adresse de la page d'administration de l'arbre : conservée pour
// ne pas casser les liens existants.
export default async function TreeMembersRedirect({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  permanentRedirect(`/trees/${slug}/admin`);
}
