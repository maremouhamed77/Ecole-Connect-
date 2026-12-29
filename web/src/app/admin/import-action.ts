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
/** Numéro de l'élève : un nombre affiché « 0457 » par Excel est lu 0457, pas 457. */
const numberText = (c: ExcelJS.Cell) => cellText(c.value).padStart(typeof c.value === "number" && /^0+$/.test(c.numFmt ?? "") ? c.numFmt.length : 0, "0");
/** Comme login_key dans la base : A-12, A12 et a 12 sont le même numéro. */
const keyOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const nameOf = (first: string, last: string) => `${first} ${last}`.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
function parseDate(s: string): string | null | "invalid" {
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!m) return "invalid";
  const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return isNaN(new Date(iso).getTime()) ? "invalid" : iso;
}

/**
 * Import Excel : chaque ligne est validée. Sans numéro, la base attribue le suivant, dans l'ordre du fichier.
 * Pas de doublon : un numéro déjà pris est ignoré ; sans numéro, le même nom avec la même date de naissance (ou une date absente) aussi.
 */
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
  type Known = { matricule: string; first_name: string; last_name: string; birth_date: string | null };
  const known: Known[] = [];
  for (let from = 0; ; from += 1000) { // la base rend 1000 lignes au plus par lecture
    const { data, error } = await supabase.from("students").select("matricule, first_name, last_name, birth_date").eq("school_id", schoolId).order("id").range(from, from + 999);
    if (error) return { error: humanError(error) };
    known.push(...data);
    if (data.length < 1000) break;
  }
  const byKey = new Map<string, Known>(), byPerson = new Map<string, Known[]>();
  const remember = (s: Known) => {
    byKey.set(keyOf(s.matricule), s);
    const n = nameOf(s.first_name, s.last_name);
    byPerson.set(n, [...(byPerson.get(n) ?? []), s]);
  };
  known.forEach(remember);
  const who = (s: Known) => `${s.first_name} ${s.last_name.toUpperCase()} (n° ${s.matricule})`;
  const report: NonNullable<ImportState["report"]> = [];
  let created = 0;

  // Les lignes qui ont un numéro passent d'abord : un numéro attribué ne prend jamais celui d'une ligne suivante.
  const lines = Array.from({ length: ws.rowCount - 1 }, (_, k) => k + 2);
  const numbered = (i: number) => !!numberText(ws.getRow(i).getCell(1));
  for (const i of [...lines.filter(numbered), ...lines.filter((x) => !numbered(x))]) {
    const r = ws.getRow(i);
    const [prenom, nom, sexe, naiss, lieu, adresse, tel, classe] = Array.from({ length: 8 }, (_, k) => cellText(r.getCell(k + 2).value));
    const matricule = numberText(r.getCell(1)).toUpperCase();
    if (![matricule, prenom, nom].some(Boolean)) continue;
    const errors: string[] = [];
    if (matricule && !keyOf(matricule)) errors.push("matricule sans chiffre ni lettre");
    if (!prenom) errors.push("prénom manquant");
    if (!nom) errors.push("nom manquant");
    const g = sexe.toUpperCase().slice(0, 1);
    if (sexe && !["M", "F", "G"].includes(g)) errors.push("sexe invalide (M ou F)");
    const birth = parseDate(naiss);
    if (birth === "invalid") errors.push("date de naissance invalide");
    const cls = classe ? byName.get(classe.toLowerCase().replace(/\s+/g, " ")) : undefined;
    if (classe && !cls) errors.push(`classe « ${classe} » inconnue`);
    if (errors.length) { report.push({ line: i, status: "erreur", text: errors.join(", ") }); continue; }
    if (matricule) {
      const same = byKey.get(keyOf(matricule));
      if (same) { report.push({ line: i, status: "ignore", text: `numéro ${matricule} déjà pris par ${who(same)}` }); continue; }
    } else {
      const same = byPerson.get(nameOf(prenom, nom))?.find((s) => !s.birth_date || !birth || s.birth_date === birth);
      if (same) { report.push({ line: i, status: "ignore", text: `déjà enregistré : ${who(same)}. Si c'est une autre personne, donnez-lui un numéro dans la colonne Matricule` }); continue; }
    }

    const { data, error } = await supabase.from("students").insert({
      school_id: schoolId, matricule: matricule || null, first_name: prenom, last_name: nom, gender: g === "G" ? "M" : g || null,
      birth_date: birth, birth_place: lieu || null, address: adresse || null, phone: tel || null,
    }).select("id, matricule, first_name, last_name, birth_date").single();
    if (error) { report.push({ line: i, status: "erreur", text: humanError(error) }); continue; }
    remember(data);
    if (cls && year) {
      const { error: e2 } = await supabase.from("enrollments").insert({
        school_id: schoolId, student_id: data.id, class_id: cls.id, academic_year_id: year.id, kind: "inscription",
      });
      if (e2) { report.push({ line: i, status: "erreur", text: "élève créé, mais affectation impossible : " + humanError(e2) }); continue; }
    }
    created++;
    report.push({ line: i, status: "ok", text: `${who(data)}${cls ? " → " + cls.name : ""}` });
  }
  report.sort((a, b) => a.line - b.line);
  revalidatePath("/admin/eleves");
  const errs = report.filter((r) => r.status === "erreur").length;
  const skipped = report.filter((r) => r.status === "ignore").length;
  return {
    ok: created > 0 || errs === 0,
    message: `${created} élève(s) importé(s), ${skipped} ligne(s) ignorée(s), ${errs} ligne(s) en erreur.`,
    error: errs && !created ? "Aucun élève importé : corrigez les lignes en erreur." : undefined,
    report,
  };
}
