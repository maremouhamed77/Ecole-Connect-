import { requireRole } from "@/lib/auth";
import { todayDakar } from "@/lib/distance";
import { monthOf } from "@/lib/heures";
import { pdfResponse, pdfSchool } from "@/lib/pdf";
import { statementsPdf, type StatementPdf } from "@/lib/pdf-admin";
import { loadStatement, loadVacataires } from "../data";

/** États du mois : ?enseignant=… pour un seul, sinon tous les vacataires, une page ou plus par personne. */
export async function GET(request: Request) {
  const { supabase, schoolId } = await requireRole("admin");
  const sp = new URL(request.url).searchParams, month = monthOf(sp.get("mois") ?? undefined, todayDakar()), one = sp.get("enseignant");
  const ids = one ? [one] : (await loadVacataires(supabase, schoolId, month)).map((v) => v.teacher_id);
  const [{ data: teachers }, school] = await Promise.all([
    supabase.from("teachers").select("id, first_name, last_name, matricule, specialty").eq("school_id", schoolId).in("id", ids.filter((x) => /^[0-9a-f-]{36}$/i.test(x))).order("last_name").order("first_name"),
    pdfSchool(supabase, schoolId),
  ]);
  if (!teachers?.length || !school) return new Response("Aucun état pour ce mois.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const list: StatementPdf[] = await Promise.all(teachers.map(async (t) => ({ teacher: t, month, st: await loadStatement(supabase, t.id, month) })));
  return pdfResponse(await statementsPdf(school, list), `heures-${month}${list.length === 1 ? `-${list[0].teacher.last_name}` : ""}.pdf`);
}
