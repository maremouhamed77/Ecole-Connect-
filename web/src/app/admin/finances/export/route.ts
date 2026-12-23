import { requireRole } from "@/lib/auth";
import { FEES_STAFF } from "@/lib/staff";
import { late, loadBalances } from "@/lib/finances";
import { xlsxResponse } from "@/lib/xlsx";

export async function GET() {
  const { supabase, schoolId, active } = await requireRole("admin", FEES_STAFF);
  const balances = await loadBalances(supabase, schoolId);
  const names = new Map<string, { first_name: string; last_name: string; matricule: string }>();
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase.from("students").select("id, first_name, last_name, matricule").eq("school_id", schoolId).order("id").range(from, from + 999);
    for (const s of data ?? []) names.set(s.id, s);
    if ((data ?? []).length < 1000) break;
  }
  const rows = balances.filter((b) => names.has(b.student_id)).map((b) => ({ ...b, ...names.get(b.student_id)! }))
    .sort((a, b) => a.class_name.localeCompare(b.class_name) || a.last_name.localeCompare(b.last_name));
  return xlsxResponse(`finances-${active.school_code}-${new Date().toISOString().slice(0, 10)}.xlsx`, "Soldes",
    ["Matricule", "Nom", "Prénom", "Classe", "Total de l'année", "Dû à ce jour", "Payé", "En retard", "Reste sur l'année"],
    rows.map((r) => [r.matricule, r.last_name, r.first_name, r.class_name, r.total, r.due_now, r.paid, late(r), r.total - r.paid]));
}
