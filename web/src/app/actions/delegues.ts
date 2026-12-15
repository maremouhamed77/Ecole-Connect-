"use server";
import { revalidatePath } from "next/cache";
import { getSession, type ActionState } from "@/lib/auth";
import { humanError, str } from "@/lib/format";

const TITLES = ["Délégué", "Délégué suppléant", "Responsable de classe"];

/** Désigner un délégué : administration ou enseignant de la classe (vérifié par RLS). */
export async function addDelegate(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await getSession();
  if (!s?.active) return { error: "Session expirée, reconnectez-vous." };
  const classId = str(f, "class_id"), studentId = str(f, "student_id"), title = str(f, "title") ?? "Délégué";
  if (!studentId) return { error: "Choisissez un élève.", fields: { student_id: "Choisissez un élève." } };
  if (!TITLES.includes(title)) return { error: "Fonction inconnue." };
  const { error } = await s.supabase.from("class_delegates").upsert(
    { class_id: classId, student_id: studentId, school_id: s.active.school_id, title }, { onConflict: "class_id,student_id" });
  if (error) return { error: humanError(error) };
  revalidatePath("/", "layout");
  return { ok: true, message: "Délégué enregistré : il peut maintenant noter les devoirs de la classe." };
}

export async function removeDelegate(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await getSession();
  if (!s) return { error: "Session expirée, reconnectez-vous." };
  const { error, count } = await s.supabase.from("class_delegates").delete({ count: "exact" })
    .eq("class_id", str(f, "class_id")!).eq("student_id", str(f, "student_id")!);
  if (error) return { error: humanError(error) };
  if (!count) return { error: "Action non autorisée." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Retiré." };
}

/** Le délégué note un devoir donné en classe, au nom de l'enseignant de la matière. */
export async function saveDelegateWork(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await getSession();
  if (!s) return { error: "Session expirée, reconnectez-vous." };
  const id = str(f, "id");
  const [classId, subjectId, teacherId] = (str(f, "matiere") ?? "").split(":");
  const title = str(f, "title"), body = str(f, "body"), due = str(f, "due_date");
  const fields: Record<string, string> = {};
  if (!subjectId || !teacherId) fields.matiere = "Choisissez la matière.";
  if (!title || title.length < 3) fields.title = "Indiquez le travail demandé (3 caractères minimum).";
  if (!due || !/^\d{4}-\d{2}-\d{2}$/.test(due)) fields.due_date = "Indiquez pour quand il faut le faire.";
  if (Object.keys(fields).length) return { error: "Veuillez compléter le formulaire.", fields };
  const { data: me } = await s.supabase.rpc("my_student_ids");
  const studentId = Array.isArray(me) ? (me[0] as unknown as string) : (me as unknown as string);
  if (!studentId) return { error: "Votre dossier d'élève n'est pas relié à votre compte." };
  const { data: cl } = await s.supabase.from("classes").select("school_id").eq("id", classId).maybeSingle();
  if (!cl) return { error: "Classe introuvable." };
  if ((body ?? "").length > 5000 || title!.length > 150) return { error: "Texte trop long." };
  const row = {
    class_id: classId, subject_id: subjectId, teacher_id: teacherId, kind: "devoir", title, body,
    due_at: `${due}T08:00:00+00:00`, delegate_id: studentId, created_by: s.user.id, school_id: cl.school_id,
  };
  const q = id
    ? s.supabase.from("assignments").update(row).eq("id", id).eq("created_by", s.user.id)
    : s.supabase.from("assignments").insert(row);
  const { error } = await q;
  if (error) return { error: error.code === "42501" ? "Vous n'êtes pas délégué de cette classe." : humanError(error) };
  revalidatePath("/eleve", "layout");
  return { ok: true, message: id ? "Devoir modifié." : "Devoir ajouté : toute la classe et les parents le voient." };
}

export async function deleteDelegateWork(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await getSession();
  if (!s) return { error: "Session expirée, reconnectez-vous." };
  const { error, count } = await s.supabase.from("assignments").delete({ count: "exact" }).eq("id", str(f, "id")!).eq("created_by", s.user.id);
  if (error) return { error: humanError(error) };
  if (!count) return { error: "Action non autorisée." };
  revalidatePath("/eleve", "layout");
  return { ok: true, message: "Devoir supprimé." };
}
