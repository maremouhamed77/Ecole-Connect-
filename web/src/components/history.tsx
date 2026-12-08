import type { SupabaseClient } from "@supabase/supabase-js";
import { describeLog } from "@/lib/audit";
import { fmtDateTime } from "@/lib/format";

export async function History({ supabase, entityId }: { supabase: SupabaseClient; entityId: string }) {
  const { data } = await supabase.from("audit_logs").select("*").eq("entity_id", entityId).order("created_at", { ascending: false }).limit(20);
  return (
    <section className="card">
      <h2 className="font-semibold text-navy">Historique des modifications</h2>
      <ul className="mt-3 space-y-2 text-sm">
        {(data ?? []).map((l) => {
          const d = describeLog(l);
          return (
            <li key={l.id} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 pb-2">
              <span>{d.what}{d.changes && <span className="text-slate-500"> ({d.changes})</span>}</span>
              <span className="text-xs text-slate-400">{fmtDateTime(l.created_at)}</span>
            </li>
          );
        })}
        {!data?.length && <li className="text-slate-500">Aucune modification enregistrée.</li>}
      </ul>
    </section>
  );
}
