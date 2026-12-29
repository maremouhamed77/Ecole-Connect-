"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession, requireRole, type ActionState } from "@/lib/auth";
import { ATTENDANCE_STAFF } from "@/lib/staff";
import { toIso } from "@/lib/distance";
import { humanError, str } from "@/lib/format";

const fail = (fields: Record<string, string>): ActionState => ({ error: Object.values(fields).join(" "), fields });
const TIME_RE = /^\d{2}:\d{2}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function teacher() {
  const ctx = await requireRole("teacher");
  const { data: me } = await ctx.supabase.from("teachers").select("id").eq("school_id", ctx.schoolId).eq("user_id", ctx.user.id).maybeSingle();
  if (!me) throw new Error("Fiche enseignant introuvable");
  return { ...ctx, teacherId: me.id as string };
}

/** Supprime une ligne : la base vérifie les droits (RLS). */
async function remove(table: string, id: string | null, path: string, label: string): Promise<ActionState> {
  const s = await getSession();
  if (!s) return { error: "Session expirée : reconnectez-vous." };
  const { error, count } = await s.supabase.from(table).delete({ count: "exact" }).eq("id", id ?? "");
  if (error) return { error: humanError(error) };
  if (!count) return { error: "Vous n'avez pas les droits pour cette action." };
  revalidatePath(path);
  return { ok: true, message: label };
}

// ------------------------------------------------------------------ Emploi du temps (administration)
export async function addSlot(_: ActionState, f: FormData): Promise<ActionState> {
  const ctx = await requireRole("admin");
  const fields: Record<string, string> = {};
  const classId = str(f, "class_id"), subjectId = str(f, "subject_id");
  const weekday = Number(str(f, "weekday"));
  const starts = str(f, "starts"), ends = str(f, "ends");
  if (!classId) fields.class_id = "Choisissez la classe.";
  if (!subjectId) fields.subject_id = "Choisissez la matière.";
  if (!(weekday >= 1 && weekday <= 6)) fields.weekday = "Choisissez le jour.";
  if (!starts || !TIME_RE.test(starts) || !ends || !TIME_RE.test(ends)) fields.starts = "Heures de début et de fin obligatoires.";
  else if (ends <= starts) fields.ends = "L'heure de fin doit suivre l'heure de début.";
  if (Object.keys(fields).length) return fail(fields);
  // Enseignant : celui de la matière dans la classe, sauf choix explicite
  let teacherId = str(f, "teacher_id");
  if (!teacherId) {
    const { data } = await ctx.supabase.from("class_subjects").select("teacher_id").eq("class_id", classId!).eq("subject_id", subjectId!).maybeSingle();
    teacherId = data?.teacher_id ?? null;
  }
  const { data: clash } = await ctx.supabase.from("timetable_slots").select("id").eq("class_id", classId!).eq("weekday", weekday)
    .lt("starts", ends!).gt("ends", starts!).limit(1);
  if (clash?.length) return { error: "La classe a déjà un cours sur ce créneau." };
  const { error } = await ctx.supabase.from("timetable_slots").insert({
    school_id: ctx.schoolId, class_id: classId, subject_id: subjectId, teacher_id: teacherId, weekday, starts, ends, room: str(f, "room"),
  });
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/emplois-du-temps");
  return { ok: true, message: "Cours ajouté à l'emploi du temps." };
}
export async function deleteSlot(_: ActionState, f: FormData) {
  return remove("timetable_slots", str(f, "id"), "/admin/emplois-du-temps", "Cours retiré.");
}

// ------------------------------------------------------------------ Notes (enseignant)
export async function createEvaluation(_: ActionState, f: FormData): Promise<ActionState> {
  const t = await teacher();
  const fields: Record<string, string> = {};
  const [classId, subjectId] = (str(f, "class_subject") ?? "").split("|");
  const { data: cs } = classId && subjectId
    ? await t.supabase.from("class_subjects").select("id").eq("class_id", classId).eq("subject_id", subjectId).eq("teacher_id", t.teacherId).maybeSingle()
    : { data: null };
  if (!cs) fields.class_subject = "Choisissez une de vos classes.";
  const title = str(f, "title");
  if (!title || title.length < 2) fields.title = "Intitulé obligatoire.";
  const date = str(f, "eval_date");
  if (!date || !DATE_RE.test(date)) fields.eval_date = "Date obligatoire.";
  const outOf = Number(str(f, "out_of") ?? 20), coef = Number(str(f, "coefficient") ?? 1), period = Number(str(f, "period") ?? 1);
  if (!(outOf > 0 && outOf <= 100)) fields.out_of = "Barème entre 1 et 100.";
  if (!(coef > 0 && coef <= 10)) fields.coefficient = "Coefficient entre 0,5 et 10.";
  if (!(period >= 1 && period <= 3)) fields.period = "Période invalide.";
  if (Object.keys(fields).length) return fail(fields);
  const { data, error } = await t.supabase.from("evaluations").insert({
    school_id: t.schoolId, class_id: classId, subject_id: subjectId, teacher_id: t.teacherId, title, eval_date: date,
    out_of: outOf, coefficient: coef, period, published: true, created_by: t.user.id,
  }).select("id").single();
  if (error) return { error: humanError(error) };
  revalidatePath("/enseignant/notes");
  redirect(`/enseignant/notes/${data.id}`);
}

/** Saisie des notes d'une évaluation : champs note_<élève> et statut_<élève>. */
export async function saveGrades(_: ActionState, f: FormData): Promise<ActionState> {
  const t = await teacher();
  const evalId = str(f, "evaluation_id");
  const { data: ev } = await t.supabase.from("evaluations").select("id, out_of, class_id").eq("id", evalId ?? "").eq("teacher_id", t.teacherId).maybeSingle();
  if (!ev) return { error: "Évaluation introuvable." };
  const rows: { evaluation_id: string; student_id: string; school_id: string; value: number | null; status: string; comment: string | null }[] = [];
  const empty: string[] = [];
  const errors: string[] = [];
  for (const [k] of f.entries()) {
    if (!k.startsWith("statut_")) continue;
    const sid = k.slice(7);
    const status = str(f, k) ?? "note";
    const raw = (str(f, `note_${sid}`) ?? "").replace(",", ".");
    const comment = str(f, `commentaire_${sid}`);
    if (status === "note") {
      if (!raw) { empty.push(sid); continue; }
      const v = Number(raw);
      if (Number.isNaN(v) || v < 0 || v > Number(ev.out_of)) { errors.push(raw); continue; }
      rows.push({ evaluation_id: ev.id, student_id: sid, school_id: t.schoolId, value: Math.round(v * 100) / 100, status, comment });
    } else if (["absent", "dispense", "non_rendu"].includes(status)) {
      rows.push({ evaluation_id: ev.id, student_id: sid, school_id: t.schoolId, value: null, status, comment });
    }
  }
  if (errors.length) return { error: `Note(s) invalide(s) : ${errors.join(", ")}. Les notes vont de 0 à ${ev.out_of}.` };
  if (rows.length) {
    const { error } = await t.supabase.from("grades").upsert(rows, { onConflict: "evaluation_id,student_id" });
    if (error) return { error: humanError(error) };
  }
  if (empty.length) await t.supabase.from("grades").delete().eq("evaluation_id", ev.id).in("student_id", empty);
  revalidatePath(`/enseignant/notes/${ev.id}`);
  revalidatePath("/enseignant/notes");
  return { ok: true, message: `${rows.length} note(s) enregistrée(s), visibles tout de suite.` };
}

export async function deleteEvaluation(_: ActionState, f: FormData) {
  return remove("evaluations", str(f, "id"), "/enseignant/notes", "Évaluation supprimée.");
}

// ------------------------------------------------------------------ Absences et retards
/** Appel : une case par élève (present / absent / retard). */
export async function saveRollCall(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await getSession();
  if (!s?.active || !["teacher", "admin"].includes(s.active.role)) return { error: "Accès refusé." };
  const classId = str(f, "class_id"), day = str(f, "day"), starts = str(f, "starts"), ends = str(f, "ends");
  if (!classId || !day || !DATE_RE.test(day)) return { error: "Classe et date obligatoires." };
  if (!starts || !TIME_RE.test(starts) || !ends || !TIME_RE.test(ends) || ends <= starts) return { error: "Indiquez l'heure de début et de fin du cours." };
  const rows: Record<string, unknown>[] = [];
  for (const [k] of f.entries()) {
    if (!k.startsWith("presence_")) continue;
    const sid = k.slice(9), v = str(f, k);
    if (v === "absent") rows.push({ school_id: s.active.school_id, student_id: sid, class_id: classId, kind: "absence", day, starts, ends, recorded_by: s.user.id });
    if (v === "retard") {
      const m = Number(str(f, `minutes_${sid}`) ?? 5);
      rows.push({ school_id: s.active.school_id, student_id: sid, class_id: classId, kind: "retard", day, starts, minutes: m >= 1 && m <= 240 ? m : 5, recorded_by: s.user.id });
    }
  }
  let n = 0;
  for (const r of rows) {
    const { error: e } = await s.supabase.from("attendance").insert(r);
    if (!e) n++; else if (e.code !== "23505") return { error: humanError(e) };
  }
  // L'appel, même sans absent, constate que le cours a eu lieu (heures des vacataires)
  const { data: seen, error: e2 } = s.active.role === "teacher"
    ? await s.supabase.rpc("record_roll_call", { p_class: classId, p_day: day, p_starts: starts, p_ends: ends }) : { data: null, error: null };
  revalidatePath("/", "layout");
  const heard = e2 ? " L'heure de cours n'a pas pu être constatée : signalez-la à l'administration."
    : seen === "a_confirmer" ? " L'administration confirmera l'heure de cours (hors emploi du temps ou appel fait un autre jour)."
    : seen === "mois_valide" ? " Les heures de ce mois sont déjà validées : voyez l'administration si ce cours manque." : "";
  return { ok: true, message: (rows.length ? `Appel enregistré : ${n} absence(s) ou retard(s) signalé(s).` : "Appel enregistré : tous les élèves sont présents.") + heard };
}

/** Validation par la vie scolaire (justifiée ou non, avec le motif retenu). */
export async function setJustified(_: ActionState, f: FormData): Promise<ActionState> {
  const ctx = await requireRole("admin", ATTENDANCE_STAFF);
  const justified = str(f, "justified") === "1";
  const { error, count } = await ctx.supabase.from("attendance").update({ justified, reason: str(f, "reason") }, { count: "exact" }).eq("id", str(f, "id") ?? "");
  if (error) return { error: humanError(error) };
  if (!count) return { error: "Ligne introuvable." };
  revalidatePath("/admin/absences");
  return { ok: true, message: justified ? "Marquée comme justifiée." : "Marquée comme non justifiée." };
}
export async function deleteAttendance(_: ActionState, f: FormData) {
  return remove("attendance", str(f, "id"), "/admin/absences", "Ligne supprimée.");
}

/** La famille transmet un motif ; la vie scolaire valide ensuite. */
export async function justifyAbsence(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await getSession();
  if (!s) return { error: "Session expirée : reconnectez-vous." };
  const reason = str(f, "reason");
  if (!reason || reason.length < 3) return { error: "Expliquez le motif en quelques mots.", fields: { reason: "Motif obligatoire." } };
  const { error } = await s.supabase.rpc("justify_attendance", { p_id: str(f, "id"), p_reason: reason });
  if (error) return { error: humanError(error) };
  revalidatePath("/", "layout");
  return { ok: true, message: "Motif envoyé à la vie scolaire." };
}

// ------------------------------------------------------------------ Informations et agenda (administration)
export async function addAnnouncement(_: ActionState, f: FormData): Promise<ActionState> {
  const ctx = await requireRole("admin");
  const title = str(f, "title"), body = str(f, "body");
  const fields: Record<string, string> = {};
  if (!title || title.length < 3) fields.title = "Titre obligatoire.";
  if (!body) fields.body = "Message obligatoire.";
  if (Object.keys(fields).length) return fail(fields);
  const audience = ["tous", "familles", "enseignants"].includes(str(f, "audience") ?? "") ? str(f, "audience") : "tous";
  const { error } = await ctx.supabase.from("announcements").insert({
    school_id: ctx.schoolId, title, body, audience, class_id: str(f, "class_id"), created_by: ctx.user.id,
  });
  if (error) return { error: humanError(error) };
  revalidatePath("/", "layout");
  return { ok: true, message: "Information publiée." };
}
export async function deleteAnnouncement(_: ActionState, f: FormData) {
  return remove("announcements", str(f, "id"), "/admin/communication", "Information supprimée.");
}

export async function addEvent(_: ActionState, f: FormData): Promise<ActionState> {
  const ctx = await requireRole("admin");
  const fields: Record<string, string> = {};
  const title = str(f, "title");
  if (!title || title.length < 3) fields.title = "Titre obligatoire.";
  const startsAt = toIso(str(f, "date"), str(f, "starts") ?? "08:00");
  if (!startsAt) fields.date = "Date obligatoire.";
  const endsAt = str(f, "ends") ? toIso(str(f, "date"), str(f, "ends")) : null;
  if (startsAt && endsAt && endsAt < startsAt) fields.ends = "La fin doit suivre le début.";
  if (Object.keys(fields).length) return fail(fields);
  const { error } = await ctx.supabase.from("school_events").insert({
    school_id: ctx.schoolId, title, description: str(f, "description"), starts_at: startsAt, ends_at: endsAt,
    location: str(f, "location"), class_id: str(f, "class_id"), created_by: ctx.user.id,
  });
  if (error) return { error: humanError(error) };
  revalidatePath("/", "layout");
  return { ok: true, message: "Événement ajouté à l'agenda." };
}
export async function deleteEvent(_: ActionState, f: FormData) {
  return remove("school_events", str(f, "id"), "/admin/communication", "Événement supprimé.");
}

/** Enregistrement d'une absence par l'administration (appel téléphonique d'un parent, etc.). */
export async function recordAbsence(_: ActionState, f: FormData): Promise<ActionState> {
  const ctx = await requireRole("admin", ATTENDANCE_STAFF);
  const fields: Record<string, string> = {};
  const studentId = str(f, "student_id"), day = str(f, "day");
  if (!studentId) fields.student_id = "Choisissez l'élève.";
  if (!day || !DATE_RE.test(day)) fields.day = "Date obligatoire.";
  const kind = str(f, "kind") === "retard" ? "retard" : "absence";
  const starts = str(f, "starts"), ends = str(f, "ends");
  if (Object.keys(fields).length) return fail(fields);
  const minutes = kind === "retard" ? Number(str(f, "minutes") ?? 5) : null;
  const { error } = await ctx.supabase.from("attendance").insert({
    school_id: ctx.schoolId, student_id: studentId, kind, day, starts: starts || null, ends: kind === "absence" ? ends || null : null,
    minutes, justified: str(f, "justified") === "1", reason: str(f, "reason"), recorded_by: ctx.user.id,
  });
  if (error) return { error: error.code === "23505" ? "Déjà enregistré pour ce créneau." : humanError(error) };
  revalidatePath("/admin/absences");
  return { ok: true, message: "Enregistré." };
}
