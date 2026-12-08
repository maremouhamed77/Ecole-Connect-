"use server";
import ExcelJS from "exceljs";
import { revalidatePath } from "next/cache";
import { requireRole, type ActionState } from "@/lib/auth";
import { humanError } from "@/lib/format";
import { classOptions, currentYear } from "@/lib/school";

export type ImportState = ActionState & { report?: { line: number; status: "ok" | "erreur" | "ignore"; text: string }[] };

function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object" && "text" in v) return String(v.text);
  if (typeof v === "object" && "result" in v) return String(v.result ?? "");
  return String(v).trim();
}
function parseDate(s: string): string | null | "invalid" {
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!m) return "invalid";
  const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return isNaN(new Date(iso).getTime()) ? "invalid" : iso;
}

/** Import Excel : chaque ligne est validée ; les matricules déjà présents sont ignorés (pas de doublon). */
export async function importStudents(_: ImportState, f: FormData): Promise<ImportState> {
  const { supabase, schoolId } = await requireRole("admin");
  const file = f.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choisissez un fichier Excel (.xlsx)." };
  if (file.size > 5 * 1024 * 1024) return { error: "Fichier trop volumineux (5 Mo maximum)." };
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(Buffer.from(await file.arrayBuffer()) as unknown as ArrayBuffer);
  } catch {
    return { error: "Ce fichier n'est pas un classeur Excel .xlsx valide. Utilisez le modèle fourni." };
  }
  const ws = wb.worksheets[0];
  if (!ws || ws.rowCount < 2) return { error: "Le fichier ne contient aucune ligne d'élève." };

  const year = await currentYear(supabase, schoolId);
  const classes = await classOptions(supabase, schoolId, year?.id);
  const byName = new Map(classes.map((c) => [c.name.toLowerCase().replace(/\s+/g, " "), c]));
  const { data: existing } = await supabase.from("students").select("matricule").eq("school_id", schoolId);
  const known = new Set((existing ?? []).map((s) => s.matricule));
  const report: NonNullable<ImportState["report"]> = [];
  let created = 0;

  for (let i = 2; i <= ws.rowCount; i++) {
    const r = ws.getRow(i);
    const [mat, prenom, nom, sexe, naiss, lieu, adresse, tel, classe] = Array.from({ length: 9 }, (_, k) => cellText(r.getCell(k + 1).value));
    if (![mat, prenom, nom].some(Boolean)) continue;
    const errors: string[] = [];
    const matricule = mat.toUpperCase();
    if (!matricule) errors.push("matricule manquant");
    if (!prenom) errors.push("prénom manquant");
    if (!nom) errors.push("nom manquant");
    const g = sexe.toUpperCase().slice(0, 1);
    if (sexe && !["M", "F", "G"].includes(g)) errors.push("sexe invalide (M ou F)");
    const birth = parseDate(naiss);
    if (birth === "invalid") errors.push("date de naissance invalide");
    const cls = classe ? byName.get(classe.toLowerCase().replace(/\s+/g, " ")) : undefined;
    if (classe && !cls) errors.push(`classe « ${classe} » inconnue`);
    if (errors.length) { report.push({ line: i, status: "erreur", text: errors.join(", ") }); continue; }
    if (known.has(matricule)) { report.push({ line: i, status: "ignore", text: `matricule ${matricule} déjà enregistré` }); continue; }

    const { data, error } = await supabase.from("students").insert({
      school_id: schoolId, matricule, first_name: prenom, last_name: nom, gender: g === "G" ? "M" : g || null,
      birth_date: birth, birth_place: lieu || null, address: adresse || null, phone: tel || null,
    }).select("id").single();
    if (error) { report.push({ line: i, status: "erreur", text: humanError(error) }); continue; }
    known.add(matricule);
    if (cls && year) {
      const { error: e2 } = await supabase.from("enrollments").insert({
        school_id: schoolId, student_id: data.id, class_id: cls.id, academic_year_id: year.id, kind: "inscription",
      });
      if (e2) { report.push({ line: i, status: "erreur", text: "élève créé, mais affectation impossible : " + humanError(e2) }); continue; }
    }
    created++;
    report.push({ line: i, status: "ok", text: `${prenom} ${nom.toUpperCase()}${cls ? " → " + cls.name : ""}` });
  }
  revalidatePath("/admin/eleves");
  const errs = report.filter((r) => r.status === "erreur").length;
  const skipped = report.filter((r) => r.status === "ignore").length;
  return {
    ok: created > 0 || errs === 0,
    message: `${created} élève(s) importé(s), ${skipped} déjà présent(s), ${errs} ligne(s) en erreur.`,
    error: errs && !created ? "Aucun élève importé : corrigez les lignes en erreur." : undefined,
    report,
  };
}
