"use server";
import { revalidatePath } from "next/cache";
import { requireRole, type ActionState } from "@/lib/auth";
import { todayDakar } from "@/lib/distance";
import { humanError, str } from "@/lib/format";
import { MONTH_RE } from "@/lib/heures";
import { ADVICE_KEYS } from "@/lib/conseils";
import { ACTION_LABEL } from "@/lib/suivi";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/, TIME_RE = /^\d{2}:\d{2}(:\d{2})?$/;
const admin = () => requireRole("admin");
const fail = (fields: Record<string, string>): ActionState => ({ error: Object.values(fields).join(" "), fields });

// ------------------------------------------------------------------ Élèves à suivre
export async function addFollowup(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const action = str(f, "action") ?? "", note = str(f, "note"), student = str(f, "student_id");
  if (!student || !(action in ACTION_LABEL)) return fail({ action: "Choisissez ce qui a été fait." });
  if (action === "note" && !note) return fail({ note: "Écrivez la note." });
  if (note && note.length > 1000) return fail({ note: "1 000 caractères au maximum." });
  const advice = ADVICE_KEYS.find((k) => k === str(f, "advice")) ?? null;
  const days = [15, 30, 60].includes(Number(str(f, "days"))) ? Number(str(f, "days")) : 30;
  const until = new Date(Date.parse(todayDakar() + "T12:00:00Z") + days * 864e5).toISOString().slice(0, 10);
  const { error } = await supabase.from("student_followups").insert({ school_id: schoolId, student_id: student, action, note, advice, snooze_until: action === "cloture" ? until : null });
  if (error) return { error: humanError(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: action === "cloture" ? "Classé pour le moment." : "Suivi enregistré." };
}
export async function removeFollowup(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const { error, count } = await supabase.from("student_followups").delete({ count: "exact" }).eq("id", str(f, "id") ?? "").eq("school_id", schoolId);
  if (error) return { error: humanError(error) };
  if (!count) return { error: "Seule la personne qui l'a écrite peut retirer cette ligne." };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Ligne retirée." };
}
export async function saveFollowupRules(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const num = (k: string) => Number((str(f, k) ?? "").replace(",", "."));
  const row = { absence_days: num("absence_days"), lates: num("lates"), drop_points: num("drop_points"), low_average: num("low_average") };
  const fields: Record<string, string> = {};
  if (!(Number.isInteger(row.absence_days) && row.absence_days >= 1 && row.absence_days <= 30)) fields.absence_days = "De 1 à 30 jours.";
  if (!(Number.isInteger(row.lates) && row.lates >= 1 && row.lates <= 60)) fields.lates = "De 1 à 60 retards.";
  if (!(row.drop_points >= 1 && row.drop_points <= 10)) fields.drop_points = "De 1 à 10 points.";
  if (!(row.low_average >= 1 && row.low_average <= 15)) fields.low_average = "De 1 à 15 sur 20.";
  if (Object.keys(fields).length) return fail(fields);
  const { error } = await supabase.from("followup_rules").upsert({ school_id: schoolId, ...row });
  if (error) return { error: humanError(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Seuils enregistrés." };
}

// ------------------------------------------------------------------ Documents
export async function saveSignatory(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const { error, count } = await supabase.from("schools").update({ signatory_name: str(f, "signatory_name")?.slice(0, 100) ?? null, signatory_title: str(f, "signatory_title")?.slice(0, 100) ?? null }, { count: "exact" }).eq("id", schoolId);
  if (error || !count) return { error: humanError(error) };
  revalidatePath("/admin/documents");
  return { ok: true, message: "Signataire enregistré : il figurera sur les prochains documents." };
}

// ------------------------------------------------------------------ Heures des vacataires
export async function setRecord(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await admin();
  const day = str(f, "day"), starts = str(f, "starts"), ends = str(f, "ends"), classId = str(f, "class_id");
  const fields: Record<string, string> = {};
  if (!classId) fields.class_id = "Choisissez la classe.";
  if (!day || !DATE_RE.test(day)) fields.day = "Date obligatoire.";
  if (!starts || !TIME_RE.test(starts) || !ends || !TIME_RE.test(ends)) fields.starts = "Heures de début et de fin obligatoires.";
  if (Object.keys(fields).length) return fail(fields);
  const done = str(f, "status") === "fait";
  const { error } = await supabase.rpc("set_teaching_record", { p_teacher: str(f, "teacher_id"), p_class: classId, p_day: day, p_starts: starts, p_ends: ends, p_status: done ? "fait" : "non_fait", p_note: str(f, "note")?.slice(0, 300) ?? null });
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/heures", "layout");
  return { ok: true, message: done ? "Cours compté." : "Cours non compté." };
}
/** confirm : tout ce qui reste à vérifier est fait ; validate : fige l'état ; reopen : le rouvre. */
async function monthRpc(fn: "confirm_month" | "validate_statement" | "reopen_statement", f: FormData, message: string): Promise<ActionState> {
  const { supabase } = await admin();
  const month = str(f, "month") ?? "";
  if (!MONTH_RE.test(month)) return { error: "Mois invalide." };
  const { error } = await supabase.rpc(fn, { p_teacher: str(f, "teacher_id"), p_month: month + "-01" });
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/heures", "layout");
  return { ok: true, message };
}
export const confirmMonth = async (_: ActionState, f: FormData) => monthRpc("confirm_month", f, "Cours comptés comme faits.");
export const validateStatement = async (_: ActionState, f: FormData) => monthRpc("validate_statement", f, "État validé.");
export const reopenStatement = async (_: ActionState, f: FormData) => monthRpc("reopen_statement", f, "État rouvert.");

export async function addClosure(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const label = str(f, "label"), from = str(f, "starts_on"), to = str(f, "ends_on") ?? from;
  const fields: Record<string, string> = {};
  if (!label || label.length < 2) fields.label = "Donnez un nom à cette période.";
  if (!from || !DATE_RE.test(from)) fields.starts_on = "Date obligatoire.";
  else if (!to || !DATE_RE.test(to) || to < from) fields.ends_on = "La fin doit suivre le début.";
  if (Object.keys(fields).length) return fail(fields);
  const { error } = await supabase.from("school_closures").insert({ school_id: schoolId, label: label!.slice(0, 100), starts_on: from, ends_on: to });
  if (error) return { error: error.code === "23514" ? "Une période sans cours dure 120 jours au maximum." : humanError(error) };
  revalidatePath("/admin/heures", "layout");
  return { ok: true, message: "Jours sans cours enregistrés." };
}
export async function deleteClosure(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const { error, count } = await supabase.from("school_closures").delete({ count: "exact" }).eq("id", str(f, "id") ?? "").eq("school_id", schoolId);
  if (error || !count) return { error: humanError(error) };
  revalidatePath("/admin/heures", "layout");
  return { ok: true, message: "Période retirée." };
}
