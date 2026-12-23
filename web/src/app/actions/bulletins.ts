"use server";
import { revalidatePath } from "next/cache";
import { requireRole, type ActionState } from "@/lib/auth";
import { MENTIONS } from "@/lib/bulletin";
import { humanError, str } from "@/lib/format";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const key = (f: FormData) => ({ classId: str(f, "class_id") ?? "", period: Number(str(f, "period")) });
/** Élèves présents dans le formulaire (champ caché « eleve »). */
const pupils = (f: FormData) => f.getAll("eleve").filter((x): x is string => typeof x === "string");

/** Appréciations de l'enseignant dans sa matière. La base vérifie qu'il s'agit bien de sa classe et de sa matière. */
export async function saveSubjectComments(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await requireRole("teacher");
  const { classId, period } = key(f);
  const subject = str(f, "subject_id") ?? "";
  const rows = [], empty: string[] = [];
  for (const id of pupils(f)) {
    const comment = str(f, `comment_${id}`);
    if (!comment) empty.push(id);
    else if (comment.length > 300) return { error: "Une appréciation dépasse 300 caractères." };
    else rows.push({ class_id: classId, student_id: id, period, subject_id: subject, school_id: schoolId, comment });
  }
  if (rows.length) {
    const { error } = await supabase.from("bulletin_comments").upsert(rows);
    if (error) return { error: humanError(error) };
  }
  if (empty.length) {
    const { error } = await supabase.from("bulletin_comments").delete().eq("class_id", classId).eq("period", period).eq("subject_id", subject).in("student_id", empty);
    if (error) return { error: humanError(error) };
  }
  revalidatePath("/enseignant/bulletins");
  return { ok: true, message: `${rows.length} appréciation(s) enregistrée(s).` };
}

export async function saveCouncil(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("admin");
  const { classId, period } = key(f);
  const from = str(f, "starts_on"), to = str(f, "ends_on");
  if ((from && !DATE_RE.test(from)) || (to && !DATE_RE.test(to))) return { error: "Dates de la période invalides." };
  if (from && to && to < from) return { error: "La fin de la période doit suivre son début.", fields: { ends_on: "Doit suivre le début." } };
  const rows = [];
  for (const id of pupils(f)) {
    const comment = str(f, `comment_${id}`), mention = str(f, `mention_${id}`), decision = str(f, `decision_${id}`);
    if (comment && comment.length > 500) return { error: "Une appréciation dépasse 500 caractères." };
    if (decision && decision.length > 150) return { error: "Une décision dépasse 150 caractères." };
    if (mention && !MENTIONS.includes(mention)) return { error: "Mention inconnue." };
    rows.push({ student_id: id, comment, mention, decision });
  }
  const { error } = await supabase.rpc("save_bulletin_council", { p_class: classId, p_period: period, p_from: from, p_to: to, p_rows: rows });
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/bulletins");
  return { ok: true, message: "Conseil de classe enregistré." };
}

export async function publishBulletins(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("admin");
  const { classId, period } = key(f);
  const { data, error } = await supabase.rpc("publish_bulletins", { p_class: classId, p_period: period });
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/bulletins");
  return { ok: true, message: `${data} bulletin(s) publié(s) : les familles peuvent les télécharger.` };
}
export async function reopenBulletins(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("admin");
  const { classId, period } = key(f);
  const { error } = await supabase.rpc("reopen_bulletins", { p_class: classId, p_period: period });
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/bulletins");
  return { ok: true, message: "Période rouverte." };
}
