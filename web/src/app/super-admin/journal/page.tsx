import { PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth";
import { describeLog } from "@/lib/audit";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Journal technique" };

export default async function PlatformLog() {
  const { supabase } = await requireSuperAdmin();
  // Même liste que la règle audit_platform : la base écarte ainsi les lignes des écoles sans vérifier les droits une à une
  const { data } = await supabase.from("audit_logs").select("*").or("school_id.is.null,entity.in.(schools,leads,invoices,support_access_grants,support_tickets,plans)").order("created_at", { ascending: false }).limit(200);
  return (
    <>
      <PageHeader title="Journal technique" subtitle="Établissements, formules, demandes, factures, assistance et accès support. Les données scolaires n'y figurent pas." />
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>Date</th><th>Action</th><th>Élément</th><th className="hidden md:table-cell">Champs modifiés</th></tr></thead>
          <tbody>
            {data?.map((l) => {
              const d = describeLog(l);
              return <tr key={l.id}><td className="text-xs whitespace-nowrap">{fmtDateTime(l.created_at)}</td><td>{d.what}</td><td>{d.label}</td><td className="hidden text-xs text-slate-500 md:table-cell">{d.changes}</td></tr>;
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
