"use server";
import { revalidatePath } from "next/cache";
import { getSession, requireRole, type ActionState } from "@/lib/auth";
import { jitsiUrl, toIso } from "@/lib/distance";
import { humanError, str } from "@/lib/format";

const URL_RE = /^https:\/\/[^\s]+$/;
const fail = (fields: Record<string, string>): ActionState => ({ error: Object.values(fields).join(" "), fields });

async function teacher() {
  const ctx = await requireRole("teacher");
  const { data: me } = await ctx.supabase.from("teachers").select("id").eq("school_id", ctx.schoolId).eq("user_id", ctx.user.id).maybeSingle();
  if (!me) throw new Error("Fiche enseignant introuvable");
  return { ...ctx, teacherId: me.id as string };
}

/** « classId|subjectId » choisi dans la liste des classes de l'enseignant. */
async function checkClassSubject(t: Awaited<ReturnType<typeof teacher>>, v: string | null) {
  const [classId, subjectId] = (v ?? "").split("|");
  if (!classId || !subjectId) return null;
  const { data } = await t.supabase.from("class_subjects").select("id").eq("class_id", classId).eq("subject_id", subjectId).eq("teacher_id", t.teacherId).maybeSingle();
  return data ? { classId, subjectId } : null;
}

// ------------------------------------------------------------------ Cours en ligne
export async function createSession(_: ActionState, f: FormData): Promise<ActionState> {
  const t = await teacher();
  const fields: Record<string, string> = {};
  const cs = await checkClassSubject(t, str(f, "class_subject"));
  if (!cs) fields.class_subject = "Choisissez une de vos classes.";
  const title = str(f, "title");
  if (!title || title.length < 3) fields.title = "Titre obligatoire (3 caractères minimum).";
  const startsAt = toIso(str(f, "date"), str(f, "time"));
  if (!startsAt || !str(f, "time")) fields.date = "Date et heure obligatoires.";
  else if (new Date(startsAt).getTime() < Date.now() - 60 * 60000) fields.date = "La date est déjà passée.";
  const duration = Number(str(f, "duration") ?? 60);
  if (!(duration >= 15 && duration <= 480)) fields.duration = "Durée entre 15 et 480 minutes.";
  let url = str(f, "meeting_url");
  if (str(f, "link_mode") !== "manuel") url = jitsiUrl(t.active.school_code);
  else if (!url || !URL_RE.test(url)) fields.meeting_url = "Collez le lien complet de la réunion (https://…).";
  if (Object.keys(fields).length) return fail(fields);
  const { error } = await t.supabase.from("online_sessions").insert({
    school_id: t.schoolId, class_id: cs!.classId, subject_id: cs!.subjectId, teacher_id: t.teacherId, title, starts_at: startsAt,
    duration_min: duration, meeting_url: url, notes: str(f, "notes"), created_by: t.user.id,
  });
  if (error) return { error: humanError(error) };
  revalidatePath("/enseignant/cours-en-ligne");
  return { ok: true, message: "Cours programmé : vos élèves le voient dans leur espace, avec le bouton « Rejoindre »." };
}

export async function cancelSession(_: ActionState, f: FormData): Promise<ActionState> {
  const ctx = await getSession();
  if (!ctx) return { error: "Session expirée : reconnectez-vous." };
  // enseignant (ses cours) ou administration (tous les cours) : la base applique les droits
  const { error, count } = await ctx.supabase.from("online_sessions").update({ cancelled: true }, { count: "exact" }).eq("id", str(f, "id")!);
  if (error) return { error: humanError(error) };
  if (!count) return { error: "Vous n'avez pas les droits pour cette action." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Cours annulé." };
}

// ------------------------------------------------------------------ Travail à distance
export async function createWork(_: ActionState, f: FormData): Promise<ActionState> {
  const t = await teacher();
  const fields: Record<string, string> = {};
  const cs = await checkClassSubject(t, str(f, "class_subject"));
  if (!cs) fields.class_subject = "Choisissez une de vos classes.";
  const kind = str(f, "kind") === "devoir" ? "devoir" : "ressource";
  const title = str(f, "title");
  if (!title || title.length < 3) fields.title = "Titre obligatoire (3 caractères minimum).";
  const body = str(f, "body"), link = str(f, "link_url");
  if (link && !URL_RE.test(link)) fields.link_url = "Lien complet attendu (https://…).";
  if (!body && !link) fields.body = "Ajoutez des consignes ou un lien.";
  let due: string | null = null;
  if (kind === "devoir") {
    due = toIso(str(f, "due_date"), str(f, "due_time"));
    if (!due) fields.due_date = "Date limite obligatoire pour un devoir.";
  }
  if (Object.keys(fields).length) return fail(fields);
  const { error } = await t.supabase.from("assignments").insert({
    school_id: t.schoolId, class_id: cs!.classId, subject_id: cs!.subjectId, teacher_id: t.teacherId, kind, title, body,
    link_url: link, due_at: due, created_by: t.user.id,
  });
  if (error) return { error: humanError(error) };
  revalidatePath("/enseignant/travail-a-distance");
  return { ok: true, message: kind === "devoir" ? "Devoir publié pour la classe." : "Ressource publiée pour la classe." };
}

export async function deleteWork(_: ActionState, f: FormData): Promise<ActionState> {
  const t = await teacher();
  const { error, count } = await t.supabase.from("assignments").delete({ count: "exact" }).eq("id", str(f, "id")!);
  if (error) return { error: humanError(error) };
  if (!count) return { error: "Vous n'avez pas les droits pour cette action." };
  revalidatePath("/enseignant/travail-a-distance");
  return { ok: true, message: "Supprimé." };
}

export async function submitWork(_: ActionState, f: FormData): Promise<ActionState> {
  const ctx = await requireRole("student");
  const { data: me } = await ctx.supabase.from("students").select("id").eq("school_id", ctx.schoolId).eq("user_id", ctx.user.id).maybeSingle();
  if (!me) return { error: "Votre dossier élève n'est pas relié à votre compte." };
  const body = str(f, "body"), link = str(f, "link_url");
  const fields: Record<string, string> = {};
  if (link && !URL_RE.test(link)) fields.link_url = "Lien complet attendu (https://…), par exemple un document Google Drive partagé.";
  if (!body && !link) fields.body = "Écrivez votre réponse ou ajoutez un lien vers votre travail.";
  if (body && body.length > 10000) fields.body = "Réponse trop longue (10 000 caractères maximum).";
  if (Object.keys(fields).length) return fail(fields);
  const assignmentId = str(f, "assignment_id")!;
  const { data: existing } = await ctx.supabase.from("submissions").select("id").eq("assignment_id", assignmentId).eq("student_id", me.id).maybeSingle();
  const { error } = existing
    ? await ctx.supabase.from("submissions").update({ body, link_url: link }).eq("id", existing.id)
    : await ctx.supabase.from("submissions").insert({ assignment_id: assignmentId, school_id: ctx.schoolId, student_id: me.id, body, link_url: link });
  if (error) return { error: humanError(error) };
  revalidatePath("/eleve/travail-a-distance");
  return { ok: true, message: existing ? "Travail mis à jour." : "Travail rendu. Votre enseignant le verra dans son espace." };
}

export async function giveFeedback(_: ActionState, f: FormData): Promise<ActionState> {
  const t = await teacher();
  const feedback = str(f, "feedback");
  if (!feedback) return fail({ feedback: "Écrivez une appréciation." });
  if (feedback.length > 3000) return fail({ feedback: "Appréciation trop longue." });
  const { error, count } = await t.supabase.from("submissions").update({ feedback }, { count: "exact" }).eq("id", str(f, "id")!);
  if (error) return { error: humanError(error) };
  if (!count) return { error: "Vous n'avez pas les droits pour cette action." };
  revalidatePath("/enseignant/travail-a-distance", "layout");
  return { ok: true, message: "Appréciation envoyée à l'élève." };
}
