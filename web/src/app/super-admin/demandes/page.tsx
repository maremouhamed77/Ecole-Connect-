import Link from "next/link";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { LEAD_KIND, LEAD_STATUS } from "@/lib/labels";

export const metadata = { title: "Demandes commerciales" };

export default async function Leads({ searchParams }: { searchParams: Promise<{ statut?: string }> }) {
  const { statut } = await searchParams;
  const { supabase } = await requireSuperAdmin();
  const { data: all } = await supabase.from("leads").select("*").order("created_at", { ascending: false });
  const rows = (all ?? []).filter((l) => (statut ? l.status === statut : !["convertie", "refusee"].includes(l.status)));
  return (
    <>
      <PageHeader title="Demandes commerciales" subtitle="Reçues depuis le site (démonstration, inscription, devis, contact)." />
      <nav className="mb-4 flex flex-wrap gap-2 text-sm">
        <Link href="/super-admin/demandes" className={!statut ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>À traiter</Link>
        {Object.entries(LEAD_STATUS).map(([k, v]) => (
          <Link key={k} href={`?statut=${k}`} className={statut === k ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>
            {v.label} ({(all ?? []).filter((l) => l.status === k).length})
          </Link>
        ))}
      </nav>
      {!rows.length ? <Empty>Aucune demande dans cette catégorie.</Empty> : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>Reçue le</th><th>Établissement</th><th>Type</th><th className="hidden md:table-cell">Contact</th><th className="hidden md:table-cell">Élèves</th><th>Statut</th></tr></thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l.id}>
                  <td className="text-xs">{fmtDateTime(l.created_at)}</td>
                  <td><Link href={`/super-admin/demandes/${l.id}`} className="link">{l.school_name}</Link><div className="text-xs text-slate-400">{l.city}</div></td>
                  <td>{LEAD_KIND[l.kind]}</td>
                  <td className="hidden text-sm md:table-cell">{l.contact_name}<div className="text-xs text-slate-400">{l.phone}</div></td>
                  <td className="hidden md:table-cell">{l.student_count ?? "—"}</td>
                  <td><Badge tone={LEAD_STATUS[l.status].tone}>{LEAD_STATUS[l.status].label}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
