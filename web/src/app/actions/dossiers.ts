"use server";
import { revalidatePath } from "next/cache";
import { requireRole, type ActionState } from "@/lib/auth";
import { todayDakar } from "@/lib/distance";
import { SUGGESTIONS, type DocStatus } from "@/lib/dossiers";
import { humanError, str } from "@/lib/format";
import { isAdultSchool } from "@/lib/terms";

const admin = () => requireRole("admin");
const STATUS: DocStatus[] = ["recu", "dispense", "manquant"];
const s = (n: number) => (n > 1 ? "s" : "");

// ------------------------------------------------------------------ Pièces demandées
const DUP = "Cette pièce est déjà dans votre liste.";
export async function saveRequired(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const id = str(f, "id"), label = str(f, "label"), detail = str(f, "detail");
  const fields: Record<string, string> = {};
  if (!label || label.length < 2 || label.length > 80) fields.label = "Donnez le nom de la pièce (80 caractères au maximum).";
  if (detail && detail.length > 200) fields.detail = "200 caractères au maximum.";
  if (Object.keys(fields).length) return { error: Object.values(fields).join(" "), fields };
  const row = { label, detail, level_id: str(f, "level_id"), new_only: f.get("new_only") === "1", yearly: f.get("yearly") === "1" };
  const { error, count } = id
    ? await supabase.from("required_documents").update(row, { count: "exact" }).eq("id", id).eq("school_id", schoolId)
    : await supabase.from("required_documents").insert({ ...row, school_id: schoolId, position: Math.floor(Date.now() / 1000) }, { count: "exact" });
  if (error || !count) return { error: error?.code === "23505" ? DUP : humanError(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: id ? "Pièce modifiée." : "Pièce ajoutée." };
}
export async function addSuggestions(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId, active } = await admin();
  const adult = isAdultSchool(active.school_type), wanted = f.getAll("label");
  const rows = SUGGESTIONS.filter((x) => wanted.includes(x.label) && (x.adult === undefined || x.adult === adult))
    .map((x, i) => ({ school_id: schoolId, label: x.label, new_only: !!x.new_only, yearly: !!x.yearly, position: Math.floor(Date.now() / 1000) + i }));
  if (!rows.length) return { error: "Cochez au moins une pièce." };
  const { error } = await supabase.from("required_documents").insert(rows);
  if (error) return { error: error.code === "23505" ? DUP : humanError(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Pièces ajoutées." };
}
export async function toggleRequired(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const { error, count } = await supabase.from("required_documents").update({ active: str(f, "active") === "1" }, { count: "exact" }).eq("id", str(f, "id") ?? "").eq("school_id", schoolId);
  if (error || !count) return { error: humanError(error) };
  revalidatePath("/admin", "layout");
  return { ok: true };
}

// ------------------------------------------------------------------ Pointage
/** Champs « change » : élève:pièce:statut. Seules les cases modifiées sont envoyées, le travail d'un collègue n'est pas écrasé. */
export async function markDocuments(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const rows = f.getAll("change").map((x) => { const [st, d, v] = String(x).split(":"); return { s: st, d, v }; });
  if (!rows.length) return { ok: true, message: "Rien à enregistrer : aucune case n'a changé." };
  if (rows.some((r) => !STATUS.includes(r.v as DocStatus))) return { error: "Demande incomplète." };
  const { error } = await supabase.rpc("mark_documents", { p_school: schoolId, p_rows: rows });
  if (error) return { error: humanError(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: `Enregistré (${rows.length} pièce${s(rows.length)}).` };
}

// ------------------------------------------------------------------ Relance
export async function remindFamilies(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId, active } = await admin();
  const adult = isAdultSchool(active.school_type), students = [...new Set((str(f, "students") ?? "").split(",").filter(Boolean))], deadline = str(f, "deadline");
  if (!students.length) return { error: "Aucun dossier à relancer." };
  if (deadline && (!/^\d{4}-\d{2}-\d{2}$/.test(deadline) || deadline < todayDakar())) return { error: "Choisissez une date à venir.", fields: { deadline: "Date à venir." } };
  const many = students.length > 1, total = { sent: 0, no_account: 0, recent: 0, complete: 0 };
  for (let i = 0; i < students.length; i += 200) {
    const { data, error } = await supabase.rpc("remind_documents", { p_school: schoolId, p_students: students.slice(i, i + 200), p_deadline: deadline, p_min_days: many ? 7 : 1 });
    if (error) return { error: (total.sent ? `${total.sent} relance${s(total.sent)} envoyée${s(total.sent)}, puis arrêt. ` : "") + humanError(error) };
    for (const k of Object.keys(total) as (keyof typeof total)[]) total[k] += Number((data as typeof total)[k]);
  }
  revalidatePath("/admin", "layout");
  const { sent, no_account, recent, complete } = total;
  const parts = [
    sent ? `Relance envoyée pour ${sent} dossier${s(sent)}.` : "Aucune relance envoyée.",
    no_account ? `${no_account} sans compte ${adult ? "étudiant" : "parent/tuteur"} : utilisez WhatsApp ou le téléphone.` : "",
    recent ? (many ? `${recent} déjà relancé${s(recent)} depuis moins de 7 jours.` : "Déjà relancé aujourd'hui.") : "",
    complete ? `${complete} déjà complet${s(complete)}.` : "",
  ].filter(Boolean).join(" ");
  return sent ? { ok: true, message: parts } : { error: parts };
}
