import { allRows } from "@/lib/all-rows";
import { requireRole } from "@/lib/auth";
import { currentYear, classOptions } from "@/lib/school";
import { xlsxResponse } from "@/lib/xlsx";

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const { supabase, schoolId, active } = await requireRole("admin");
  const year = await currentYear(supabase, schoolId);
  const classes = await classOptions(supabase, schoolId, year?.id);
  const cn = new Map(classes.map((c) => [c.id, c.name]));
  const enr = year ? await allRows<{ student_id: string; class_id: string }>((a, b) => supabase.from("enrollments").select("student_id, class_id").eq("academic_year_id", year.id).eq("status", "actif").order("id").range(a, b)) : [];
  const classOf = new Map(enr.map((e) => [e.student_id, e.class_id]));
  let q = supabase.from("students").select("*").eq("school_id", schoolId).eq("status", sp.get("statut") === "archive" ? "archive" : "actif");
  const s = sp.get("q")?.replace(/[,()%]/g, " ").trim();
  if (s) q = q.or(`first_name.ilike.%${s}%,last_name.ilike.%${s}%,matricule.ilike.%${s}%`);
  const sexe = sp.get("sexe");
  if (sexe === "F" || sexe === "M") q = q.eq("gender", sexe);
  const sorted = q.order("last_name").order("first_name").order("id");
  let rows = await allRows((a, b) => sorted.range(a, b));
  const classe = sp.get("classe");
  if (classe === "aucune") rows = rows.filter((r) => !classOf.has(r.id));
  else if (classe) rows = rows.filter((r) => classOf.get(r.id) === classe);
  return xlsxResponse(
    `eleves-${active.school_code}-${new Date().toISOString().slice(0, 10)}.xlsx`, "Élèves",
    ["Matricule", "Prénom", "Nom", "Sexe", "Date de naissance", "Lieu de naissance", "Adresse", "Téléphone", "Classe"],
    rows.map((r) => [r.matricule, r.first_name, r.last_name, r.gender, r.birth_date ? r.birth_date.split("-").reverse().join("/") : null,
      r.birth_place, r.address, r.phone, classOf.get(r.id) ? cn.get(classOf.get(r.id)!) ?? "" : ""]),
  );
}
