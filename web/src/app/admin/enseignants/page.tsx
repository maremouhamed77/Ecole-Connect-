import Link from "next/link";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "Enseignants" };

export default async function Teachers({ searchParams }: { searchParams: Promise<{ q?: string; statut?: string }> }) {
  const sp = await searchParams;
  const { supabase, schoolId } = await requireRole("admin");
  let q = supabase.from("teachers").select("*, teacher_contracts(kind), class_subjects(id, classes(name), subjects(name))")
    .eq("school_id", schoolId).eq("status", sp.statut === "archive" ? "archive" : "actif");
  if (sp.q) {
    const s = sp.q.replace(/[,()%]/g, " ").trim();
    q = q.or(`first_name.ilike.%${s}%,last_name.ilike.%${s}%,specialty.ilike.%${s}%,matricule.ilike.%${s}%`);
  }
  const { data } = await q.order("last_name");
  return (
    <>
      <PageHeader title="Enseignants" subtitle={`${data?.length ?? 0} enseignant(s)`}
        actions={<><Link href="/admin/heures" className="btn-secondary">Heures des vacataires</Link><Link href="/admin/enseignants/nouveau" className="btn-primary">+ Ajouter un enseignant</Link></>} />
      <form className="card mb-4 flex flex-wrap gap-3" role="search">
        <input name="q" defaultValue={sp.q} placeholder="Nom, spécialité, matricule" className="input max-w-sm" />
        <select name="statut" defaultValue={sp.statut ?? ""} className="input max-w-40"><option value="">Actifs</option><option value="archive">Archivés</option></select>
        <button className="btn-primary">Rechercher</button>
      </form>
      {!data?.length ? <Empty>Aucun enseignant.</Empty> : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>Nom</th><th>Spécialité</th><th className="hidden md:table-cell">Téléphone</th><th>Affectations</th><th className="hidden md:table-cell">Compte</th></tr></thead>
            <tbody>
              {data.map((t) => {
                const cs = (t.class_subjects ?? []) as unknown as { id: string; classes: { name: string }; subjects: { name: string } }[];
                return (
                  <tr key={t.id} className="hover:bg-sky-50">
                    <td><Link href={`/admin/enseignants/${t.id}`} className="link">{t.last_name.toUpperCase()} {t.first_name}</Link>{(t.teacher_contracts as unknown as { kind: string } | null)?.kind === "vacataire" && <span className="ml-2"><Badge tone="sky">Vacataire</Badge></span>}</td>
                    <td>{t.specialty ?? "—"}</td>
                    <td className="hidden md:table-cell">{t.phone ?? "—"}</td>
                    <td className="text-xs text-slate-600">{cs.length ? `${cs.length} cours · ${[...new Set(cs.map((c) => c.classes.name))].join(", ")}` : <Badge tone="amber">Aucune</Badge>}</td>
                    <td className="hidden md:table-cell">{t.user_id ? <Badge tone="green">Actif</Badge> : <Badge>Aucun</Badge>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
