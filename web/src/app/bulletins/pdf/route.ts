import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { BULLETIN_SELECT, type BulletinData, type BulletinRow } from "@/lib/bulletin";
import { bulletinsPdf, pdfResponse, pdfSchool, type BulletinPdf } from "@/lib/pdf";

const UUID = /^[0-9a-f-]{36}$/i;
const none = (m: string, status = 404) => new Response(m, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

/**
 * ?id=… : un bulletin publié (famille, école). ?classe=…&periode=… : toute la classe (école).
 * La base décide de ce qui est lisible (RLS) : aucun droit n'est accordé ici.
 */
export async function GET(request: Request) {
  const s = await getSession();
  if (!s) redirect("/connexion");
  const sp = new URL(request.url).searchParams;
  const id = sp.get("id"), classe = sp.get("classe"), period = Number(sp.get("periode"));
  let rows: BulletinRow[] = [];
  if (id && UUID.test(id)) {
    const { data } = await s.supabase.from("bulletins").select(BULLETIN_SELECT).eq("id", id).not("published_at", "is", null);
    rows = (data ?? []) as BulletinRow[];
  } else if (classe && UUID.test(classe) && period >= 1 && period <= 3) {
    // Réservé à l'école : la fonction refuse les familles
    const { data: live, error } = await s.supabase.rpc("preview_bulletins", { p_class: classe, p_period: period });
    if (error) return none("Accès refusé.", 403);
    const { data } = await s.supabase.from("bulletins").select(BULLETIN_SELECT).eq("class_id", classe).eq("period", period);
    const saved = new Map(((data ?? []) as BulletinRow[]).map((b) => [b.student_id, b]));
    const published = [...saved.values()].filter((b) => b.published_at);
    rows = published.length ? published : ((live ?? []) as { student_id: string; data: BulletinData }[]).filter((x) => x.data.general !== null)
      .map((x) => ({ id: "", class_id: classe, period, council_comment: null, mention: null, decision: null, ...saved.get(x.student_id), student_id: x.student_id, data: x.data, published_at: null }));
  }
  rows = rows.filter((r) => r.data);
  if (!rows.length) return none("Aucun bulletin disponible.");
  const { data: st } = await s.supabase.from("students").select("id, school_id, first_name, last_name, matricule, birth_date, birth_place").in("id", rows.map((r) => r.student_id));
  const students = new Map((st ?? []).map((x) => [x.id, x]));
  const list = rows.filter((r) => students.has(r.student_id)).map((r) => ({ ...r, student: students.get(r.student_id)! }) as BulletinPdf & { student: { school_id: string } })
    .sort((a, b) => a.student.last_name.localeCompare(b.student.last_name) || a.student.first_name.localeCompare(b.student.first_name));
  const school = list.length ? await pdfSchool(s.supabase, list[0].student.school_id) : null;
  if (!school) return none("Aucun bulletin disponible.");
  const d = list[0].data;
  const who = list.length === 1 ? `${list[0].student.last_name}-${list[0].student.first_name}` : d.class;
  return pdfResponse(await bulletinsPdf(school, list), `bulletin-${who}-${d.period_type}-${d.period}.pdf`);
}
