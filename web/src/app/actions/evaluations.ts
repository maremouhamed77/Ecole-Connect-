"use server";
import { revalidatePath } from "next/cache";
import { getSession, requireRole, type ActionState } from "@/lib/auth";
import { todayDakar } from "@/lib/distance";
import { REASON_MAX, REASON_MIN } from "@/lib/evaluations";
import { fmtDate, humanError, str } from "@/lib/format";

/** Le Super Admin agit depuis la fiche d'un établissement (champ « ecole ») ; la base revérifie le droit. */
async function manager(f: FormData) {
  const s = await getSession(), school = str(f, "ecole");
  if (school && s?.profile?.is_super_admin) return { supabase: s.supabase, schoolId: school };
  return requireRole("admin");
}
const refresh = () => { revalidatePath("/admin", "layout"); revalidatePath("/super-admin", "layout"); revalidatePath("/eleve", "layout"); };

export async function saveSurvey(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await manager(f);
  const id = str(f, "id"), title = str(f, "title"), opens = str(f, "opens_on"), closes = str(f, "closes_on"), day = /^\d{4}-\d{2}-\d{2}$/, today = todayDakar();
  const fields: Record<string, string> = {};
  if (!title || title.length < 2 || title.length > 80) fields.title = "Donnez un nom (80 caractères au maximum).";
  if (!opens || !day.test(opens)) fields.opens_on = "Choisissez la date de début.";
  else if (!id && opens < today) fields.opens_on = "Cette date est déjà passée.";
  if (!closes || !day.test(closes)) fields.closes_on = "Choisissez la date de fin.";
  else if (closes < today) fields.closes_on = "Cette date est déjà passée.";
  else if (opens && closes < opens) fields.closes_on = "La fin doit être après le début.";
  if (Object.keys(fields).length) return { error: Object.values(fields).join(" "), fields };
  const { error } = await supabase.rpc("save_teacher_survey", { p_school: schoolId, p_title: title, p_opens: opens, p_closes: closes, p_id: id });
  if (error) return { error: humanError(error) };
  refresh();
  return { ok: true, message: id ? "Modifications enregistrées." : opens === today ? `Évaluation ouverte jusqu'au ${fmtDate(closes)}.` : `Évaluation prévue du ${fmtDate(opens)} au ${fmtDate(closes)}.` };
}

export async function closeSurvey(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await manager(f);
  const { error } = await supabase.rpc("close_teacher_survey", { p_id: str(f, "id") });
  if (error) return { error: humanError(error) };
  refresh();
  return { ok: true };
}

export async function rateTeacher(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("student");
  const stars = Number(str(f, "stars")), reason = str(f, "reason") ?? "";
  const fields: Record<string, string> = {};
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) fields.stars = "Touchez une étoile pour donner votre note.";
  if (reason.length < REASON_MIN) fields.reason = "Justifiez votre note en une phrase au moins.";
  else if (reason.length > REASON_MAX) fields.reason = `${REASON_MAX} caractères au maximum.`;
  if (Object.keys(fields).length) return { error: Object.values(fields).join(" "), fields };
  const { error } = await supabase.rpc("answer_teacher_survey", { p_survey: str(f, "survey"), p_teacher: str(f, "teacher"), p_stars: stars, p_reason: reason });
  if (error) return { error: humanError(error) };
  revalidatePath("/eleve", "layout");
  return { ok: true };
}
