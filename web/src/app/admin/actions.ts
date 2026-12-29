"use server";
import { createLogin, familyLogins, freeUsername, parentLogin, staffLogin } from "@/lib/accounts";
import { HEX_RE } from "@/lib/brand";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DEMO_BLOCKED, isDemoUser, requireRole, type ActionState } from "@/lib/auth";
import { humanError, str, tempPassword } from "@/lib/format";
import { isStaffRole, STAFF_LABEL } from "@/lib/staff";
import { CODE_HELP, CODE_RE, normName, subjectCode } from "@/lib/matieres";
import { CHANNELS, readRelation } from "@/lib/parente";
import { isAdultSchool } from "@/lib/terms";
import { todayDakar } from "@/lib/distance";

const admin = () => requireRole("admin");
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE_RE = /^\+?[0-9 ]{7,20}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validatePerson(f: FormData, extra: Record<string, string> = {}) {
  const fields: Record<string, string> = { ...extra };
  if (!str(f, "first_name")) fields.first_name = "Le prénom est obligatoire.";
  if (!str(f, "last_name")) fields.last_name = "Le nom est obligatoire.";
  const email = str(f, "email");
  if (email && !EMAIL_RE.test(email)) fields.email = "Adresse e-mail invalide.";
  const phone = str(f, "phone");
  if (phone && !PHONE_RE.test(phone)) fields.phone = "Numéro invalide (ex. +221 77 123 45 67).";
  return fields;
}
const fail = (fields: Record<string, string>): ActionState => ({ error: "Certains champs sont à corriger.", fields });

// ------------------------------------------------------------------ Élèves
export async function saveStudent(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const id = str(f, "id");
  const fields = validatePerson(f);
  const matricule = str(f, "matricule");
  if (id && !matricule) fields.matricule = "Le numéro est obligatoire.";
  const birth = str(f, "birth_date");
  if (birth && (!DATE_RE.test(birth) || new Date(birth) > new Date())) fields.birth_date = "Date de naissance invalide.";
  const gender = str(f, "gender");
  if (gender && !["M", "F"].includes(gender)) fields.gender = "Valeur invalide.";
  if (Object.keys(fields).length) return fail(fields);
  const row = {
    first_name: str(f, "first_name")!, last_name: str(f, "last_name")!,
    gender, birth_date: birth, birth_place: str(f, "birth_place"), address: str(f, "address"),
    phone: str(f, "phone"), email: str(f, "email")?.toLowerCase() ?? null,
    previous_school: str(f, "previous_school"),
  };
  const medical = str(f, "medical_notes");
  if (medical && medical.length > 2000) return fail({ medical_notes: "2 000 caractères au plus." });
  const TAKEN = "Ce numéro est déjà celui d'un autre élève (A-12 et A12 comptent comme le même numéro).";
  if (id) {
    const { error } = await supabase.from("students").update({ ...row, matricule: matricule!.toUpperCase() }).eq("id", id).eq("school_id", schoolId);
    if (error) return error.code === "23505" ? fail({ matricule: TAKEN }) : { error: humanError(error) };
    const mErr = await saveMedical(supabase, schoolId, id, medical);
    if (mErr) return { error: "Fiche enregistrée, sauf les informations médicales : " + mErr };
    revalidatePath(`/admin/eleves/${id}`);
    return { ok: true, message: "Fiche élève enregistrée." };
  }
  // Sans numéro saisi, la base attribue le suivant de l'établissement.
  const { data, error } = await supabase.from("students").insert({ ...row, matricule: matricule?.toUpperCase() ?? null, school_id: schoolId }).select("id").single();
  if (error) return error.code === "23505" ? fail({ matricule: TAKEN }) : { error: humanError(error) };
  const mErr = medical ? await saveMedical(supabase, schoolId, data.id, medical) : null;
  if (mErr) return { error: "Élève créé, mais les informations médicales n'ont pas été enregistrées : " + mErr };
  const classId = str(f, "class_id");
  if (classId) {
    const r = await enroll(supabase, schoolId, data.id, classId, str(f, "kind") ?? "inscription");
    if (r) return { error: "Élève créé, mais l'affectation à la classe a échoué : " + r };
  }
  redirect(`/admin/eleves/${data.id}?cree=1`);
}

type Sb = Awaited<ReturnType<typeof admin>>["supabase"];
/** Notes médicales : table à part, invisible des enseignants et des familles. N'écrit que si le texte change. */
async function saveMedical(supabase: Sb, schoolId: string, studentId: string, notes: string | null) {
  const { data: old, error } = await supabase.from("student_medical").select("notes").eq("student_id", studentId).maybeSingle();
  if (error) return humanError(error);
  if ((old?.notes ?? null) === notes) return null;
  const { error: e } = notes
    ? await supabase.from("student_medical").upsert({ student_id: studentId, school_id: schoolId, notes }, { onConflict: "student_id" })
    : await supabase.from("student_medical").delete().eq("student_id", studentId);
  return e ? humanError(e) : null;
}
async function enroll(supabase: Sb, schoolId: string, studentId: string, classId: string, kind: string) {
  const { data: cls } = await supabase.from("classes").select("academic_year_id").eq("id", classId).single();
  if (!cls) return "classe introuvable";
  const { error } = await supabase.from("enrollments").upsert(
    { school_id: schoolId, student_id: studentId, class_id: classId, academic_year_id: cls.academic_year_id, kind, status: "actif" },
    { onConflict: "student_id,academic_year_id" },
  );
  return error ? humanError(error) : null;
}

export async function enrollStudent(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const studentId = str(f, "student_id")!;
  const classId = str(f, "class_id");
  if (!classId) return fail({ class_id: "Choisissez une classe." });
  const err = await enroll(supabase, schoolId, studentId, classId, str(f, "kind") ?? "inscription");
  if (err) return { error: err };
  revalidatePath(`/admin/eleves/${studentId}`);
  return { ok: true, message: "Affectation enregistrée." };
}

export async function setStudentStatus(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const id = str(f, "id")!;
  const status = str(f, "status") === "archive" ? "archive" : "actif";
  const { error } = await supabase.from("students").update({ status }).eq("id", id).eq("school_id", schoolId);
  if (error) return { error: humanError(error) };
  revalidatePath(`/admin/eleves/${id}`);
  return { ok: true, message: status === "archive" ? "Élève archivé." : "Élève réactivé." };
}

export async function deleteStudent(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId, active } = await admin();
  if (active.staff_role !== "direction") return { error: "Seule la direction peut supprimer définitivement un dossier. Archivez-le plutôt." };
  const { error } = await supabase.from("students").delete().eq("id", str(f, "id")!).eq("school_id", schoolId);
  if (error) return { error: humanError(error) };
  redirect("/admin/eleves?supprime=1");
}

// ------------------------------------------------------------------ Parents
const NO_PARENT = "Après le bac, il n'y a pas d'espace parent/tuteur : l'étudiant gère lui-même son dossier.";
const civ = (f: FormData) => (["M", "Mme"].includes(str(f, "civility") ?? "") ? str(f, "civility") : null);

export async function saveParent(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId, active } = await admin();
  if (isAdultSchool(active.school_type)) return { error: NO_PARENT };
  const id = str(f, "id");
  const fields = validatePerson(f);
  const studentId = id ? null : str(f, "student_id");
  const rel = studentId ? readRelation(f) : null;
  if (rel && "fields" in rel) Object.assign(fields, rel.fields);
  if (!str(f, "phone") && !str(f, "email")) fields.phone = "Indiquez au moins un téléphone ou un e-mail.";
  if (Object.keys(fields).length) return fail(fields);
  const row = {
    first_name: str(f, "first_name")!, last_name: str(f, "last_name")!, phone: str(f, "phone"),
    email: str(f, "email")?.toLowerCase() ?? null, profession: str(f, "profession"), civility: civ(f),
  };
  if (id) {
    const { error } = await supabase.from("parents").update(row).eq("id", id).eq("school_id", schoolId);
    if (error) return { error: humanError(error) };
    revalidatePath(`/admin/parents/${id}`);
    return { ok: true, message: "Parent/Tuteur enregistré." };
  }
  const { data, error } = await supabase.from("parents").insert({ ...row, school_id: schoolId }).select("id").single();
  if (error) return { error: humanError(error) };
  if (studentId && rel && "value" in rel) {
    const { error: e2 } = await supabase.from("student_parents").insert({
      student_id: studentId, parent_id: data.id, relationship: rel.value,
    });
    if (e2) return { error: humanError(e2) };
    revalidatePath(`/admin/eleves/${studentId}`);
    return { ok: true, message: "Parent/Tuteur ajouté et rattaché à l'élève." };
  }
  redirect(`/admin/parents/${data.id}`);
}

export async function linkParent(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, active } = await admin();
  if (isAdultSchool(active.school_type)) return { error: NO_PARENT };
  const studentId = str(f, "student_id")!;
  const parentId = str(f, "parent_id");
  const rel = readRelation(f);
  const fields: Record<string, string> = "fields" in rel ? rel.fields : {};
  if (!parentId) fields.parent_id = "Choisissez un parent/tuteur.";
  if (!parentId || "fields" in rel) return fail(fields);
  const { error } = await supabase.from("student_parents").insert({
    student_id: studentId, parent_id: parentId, relationship: rel.value,
  });
  if (error) return { error: humanError(error) };
  revalidatePath(`/admin/eleves/${studentId}`);
  return { ok: true, message: "Parent/Tuteur rattaché." };
}

export async function setRelation(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await admin();
  const studentId = str(f, "student_id")!, parentId = str(f, "parent_id")!, rel = readRelation(f);
  if ("fields" in rel) return fail(rel.fields);
  const { data, error } = await supabase.from("student_parents").update({ relationship: rel.value }).eq("student_id", studentId).eq("parent_id", parentId).select("student_id");
  if (error) return { error: humanError(error) };
  if (!data.length) return { error: "Lien introuvable." };
  revalidatePath(`/admin/eleves/${studentId}`);
  revalidatePath(`/admin/parents/${parentId}`);
  return { ok: true, message: "Lien de parenté enregistré." };
}

/** Élève mineur : demande d'un parent/tuteur, sans laquelle la base ne donne ni identifiant ni compte. */
export async function recordAccessRequest(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const studentId = str(f, "student_id")!, parentId = str(f, "requested_by"), channel = str(f, "channel") ?? "", day = str(f, "requested_on") ?? "";
  const fields: Record<string, string> = {};
  if (!parentId) fields.requested_by = "Choisissez le parent/tuteur qui fait la demande.";
  if (!CHANNELS.includes(channel)) fields.channel = "Valeur invalide.";
  if (!DATE_RE.test(day) || Number.isNaN(Date.parse(day)) || day > todayDakar()) fields.requested_on = "Date invalide, ou dans le futur.";
  if (Object.keys(fields).length) return fail(fields);
  const { error } = await supabase.from("student_access_requests").insert({ school_id: schoolId, student_id: studentId, parent_id: parentId, channel, requested_on: day });
  if (error) return { error: error.code === "23505" ? "Une demande est déjà enregistrée pour cet élève." : humanError(error) };
  revalidatePath(`/admin/eleves/${studentId}`);
  return { ok: true, message: "Demande enregistrée." };
}

export async function cancelAccessRequest(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const { error } = await supabase.from("student_access_requests").delete().eq("id", str(f, "id")!).eq("school_id", schoolId);
  if (error) return { error: humanError(error) };
  revalidatePath(`/admin/eleves/${str(f, "student_id")}`);
  return { ok: true, message: "Demande annulée." };
}

export async function unlinkParent(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await admin();
  const studentId = str(f, "student_id")!;
  const { error } = await supabase.from("student_parents").delete().eq("student_id", studentId).eq("parent_id", str(f, "parent_id")!);
  if (error) return { error: humanError(error) };
  revalidatePath(`/admin/eleves/${studentId}`);
  revalidatePath(`/admin/parents/${str(f, "parent_id")}`);
  return { ok: true, message: "Lien supprimé." };
}

// ------------------------------------------------------------------ Enseignants
export async function saveTeacher(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const id = str(f, "id");
  const fields = validatePerson(f);
  const hired = str(f, "hired_on");
  if (hired && !DATE_RE.test(hired)) fields.hired_on = "Date invalide.";
  const kind = str(f, "contract_kind") === "vacataire" ? "vacataire" : "permanent";
  const rate = str(f, "hourly_rate") ? Number(str(f, "hourly_rate")) : null;
  if (rate !== null && !(Number.isInteger(rate) && rate >= 1 && rate <= 1000000)) fields.hourly_rate = "Montant en FCFA, sans virgule.";
  const saveContract = (teacherId: string) => supabase.from("teacher_contracts").upsert({ teacher_id: teacherId, school_id: schoolId, kind, hourly_rate_xof: rate });
  if (Object.keys(fields).length) return fail(fields);
  const row = {
    matricule: str(f, "matricule")?.toUpperCase() ?? null, first_name: str(f, "first_name")!, last_name: str(f, "last_name")!,
    gender: str(f, "gender"), email: str(f, "email")?.toLowerCase() ?? null, phone: str(f, "phone"),
    specialty: str(f, "specialty"), hired_on: hired,
  };
  if (id) {
    const { error } = await supabase.from("teachers").update(row).eq("id", id).eq("school_id", schoolId);
    if (error) return { error: humanError(error) };
    const { error: e2 } = await saveContract(id);
    if (e2) return { error: "Fiche enregistrée, mais pas le contrat : " + humanError(e2) };
    revalidatePath(`/admin/enseignants/${id}`);
    return { ok: true, message: "Enseignant enregistré." };
  }
  const { data, error } = await supabase.from("teachers").insert({ ...row, school_id: schoolId }).select("id").single();
  if (error) return error.code === "23505" ? fail({ matricule: "Ce matricule existe déjà." }) : { error: humanError(error) };
  await saveContract(data.id);
  redirect(`/admin/enseignants/${data.id}`);
}

export async function setTeacherStatus(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const id = str(f, "id")!;
  const status = str(f, "status") === "archive" ? "archive" : "actif";
  const { data: t, error } = await supabase.from("teachers").update({ status }).eq("id", id).eq("school_id", schoolId).select("user_id").single();
  if (error) return { error: humanError(error) };
  if (t?.user_id) {
    await supabase.from("memberships").update({ active: status === "actif" })
      .eq("school_id", schoolId).eq("user_id", t.user_id).eq("role", "teacher");
  }
  revalidatePath(`/admin/enseignants/${id}`);
  return { ok: true, message: status === "archive" ? "Enseignant archivé et accès désactivé." : "Enseignant réactivé." };
}

// ------------------------------------------------------------------ Comptes de connexion
function slug(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "");
}

/**
 * Crée (ou rattache) le compte de connexion d'un élève, enseignant ou parent.
 * Les droits sont vérifiés par RLS : la fiche doit être visible et modifiable par cet administrateur.
 */
export async function createAccount(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId, active } = await admin();
  if (await isDemoUser()) return { error: DEMO_BLOCKED };
  const kind = str(f, "kind") as "student" | "teacher" | "parent";
  if (kind === "parent" && isAdultSchool(active.school_type)) return { error: NO_PARENT };
  const table = { student: "students", teacher: "teachers", parent: "parents" }[kind];
  if (!table) return { error: "Type de compte inconnu." };
  const id = str(f, "id")!;
  const { data: person } = await supabase.from(table).select("*").eq("id", id).eq("school_id", schoolId).single();
  if (!person) return { error: "Fiche introuvable." };
  if (person.user_id) return { error: "Cette personne a déjà un compte." };
  if (kind === "student" && !(await familyLogins(supabase, schoolId, [id])).get(id)?.student)
    return { error: "Élève mineur : enregistrez d'abord la demande d'un parent/tuteur." };
  if (kind === "parent" && !(await parentLogin(supabase, schoolId, id)))
    return { error: "Rattachez d'abord un enfant à ce parent/tuteur : il se connecte avec le numéro de son enfant." };

  const fullName = `${person.first_name} ${person.last_name}`;
  const username = await freeUsername(supabase, kind === "student" ? slug(person.matricule) : slug(`${person.first_name}.${person.last_name}`));
  const pwd = tempPassword();
  const res = await createLogin(supabase, schoolId, {
    email: person.email ?? `${username}@comptes.ecoleconnect.invalid`, password: pwd, fullName, username,
    civility: kind === "parent" ? person.civility : kind === "teacher" ? ({ M: "M", F: "Mme" } as Record<string, string>)[person.gender] ?? null : null,
  });
  if ("error" in res) return { error: "Création du compte impossible : " + res.error };
  const userId = res.userId;
  const secret = res.created ? pwd : undefined;
  const { error: mErr } = await supabase.from("memberships").upsert(
    { school_id: schoolId, user_id: userId, role: kind, active: true }, { onConflict: "school_id,user_id,role" });
  if (mErr) return { error: humanError(mErr) };
  const { error: lErr } = await supabase.from(table).update({ user_id: userId }).eq("id", id);
  if (lErr) return { error: humanError(lErr) };
  // Pas de revalidation ici : le mot de passe provisoire doit rester affiché à l'écran.
  return secret
    ? { ok: true, message: `Compte créé. Identifiant de connexion : ${await loginFor(supabase, schoolId, kind, person, userId)}.`, secret }
    : { ok: true, message: `Un compte ÉcoleConnect existait déjà pour ${person.email} : il a été rattaché à votre établissement.` };
}

const loginFor = async (db: Parameters<typeof staffLogin>[0], school: string, kind: string, person: { id: string; matricule: string }, userId: string) =>
  kind === "student" ? (await familyLogins(db, school, [person.id])).get(person.id)?.student : kind === "parent" ? parentLogin(db, school, person.id) : staffLogin(db, school, userId, "teacher");

/** Réinitialisation par l'administration (élèves sans e-mail, oubli…). */
export async function resetAccountPassword(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  if (await isDemoUser()) return { error: DEMO_BLOCKED };
  const userId = str(f, "user_id")!;
  // Vérifie que ce compte appartient bien à l'établissement (lecture soumise à RLS)
  const { data: m } = await supabase.from("memberships").select("role").eq("school_id", schoolId).eq("user_id", userId);
  if (!m?.length) return { error: "Compte introuvable dans votre établissement." };
  const secret = tempPassword();
  const { error } = await supabase.rpc("school_reset_password", { p_school: schoolId, p_user: userId, p_password: secret });
  if (error?.message.includes("Seule la direction")) return { error: error.message + "." };
  if (error?.message.includes("partagé")) return { error: "Ce compte est partagé avec un autre établissement : la personne doit utiliser « Mot de passe oublié »." };
  if (error) return { error: humanError(error) };
  return { ok: true, message: "Nouveau mot de passe provisoire généré.", secret };
}

// ------------------------------------------------------------------ Classes & matières
export async function saveClass(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const id = str(f, "id");
  const fields: Record<string, string> = {};
  if (!str(f, "name")) fields.name = "Le nom de la classe est obligatoire.";
  if (!str(f, "level_id")) fields.level_id = "Choisissez un niveau.";
  if (!id && !str(f, "academic_year_id")) fields.academic_year_id = "Choisissez l'année scolaire.";
  const cap = str(f, "capacity");
  if (cap && !(Number(cap) > 0)) fields.capacity = "Effectif maximum invalide.";
  if (Object.keys(fields).length) return fail(fields);
  const row = {
    name: str(f, "name")!, level_id: str(f, "level_id")!, series_id: str(f, "series_id"),
    room: str(f, "room"), capacity: cap ? Number(cap) : null,
  };
  if (id) {
    const { error } = await supabase.from("classes").update(row).eq("id", id).eq("school_id", schoolId);
    if (error) return { error: humanError(error) };
    revalidatePath(`/admin/classes/${id}`);
    return { ok: true, message: "Classe enregistrée." };
  }
  const { data, error } = await supabase.from("classes")
    .insert({ ...row, school_id: schoolId, academic_year_id: str(f, "academic_year_id")! }).select("id").single();
  if (error) return error.code === "23505" ? fail({ name: "Une classe porte déjà ce nom cette année." }) : { error: humanError(error) };
  redirect(`/admin/classes/${data.id}`);
}

export async function setClassArchived(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const id = str(f, "id")!;
  const archived = str(f, "archived") === "true";
  const { error } = await supabase.from("classes").update({ archived }).eq("id", id).eq("school_id", schoolId);
  if (error) return { error: humanError(error) };
  revalidatePath(`/admin/classes/${id}`);
  return { ok: true, message: archived ? "Classe archivée." : "Classe réactivée." };
}

export async function saveClassSubject(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const classId = str(f, "class_id");
  if (!classId) return fail({ class_id: "Choisissez une classe." });
  const coef = Number(str(f, "coefficient")?.replace(",", "."));
  const fields: Record<string, string> = {};
  if (!str(f, "subject_id")) fields.subject_id = "Choisissez une matière.";
  if (!(coef > 0 && coef <= 20)) fields.coefficient = "Coefficient entre 0,5 et 20.";
  if (Object.keys(fields).length) return { error: Object.values(fields).join(" "), fields };
  const hours = str(f, "weekly_hours");
  const { error } = await supabase.from("class_subjects").upsert({
    school_id: schoolId, class_id: classId, subject_id: str(f, "subject_id")!, teacher_id: str(f, "teacher_id"),
    coefficient: coef, weekly_hours: hours ? Number(hours.replace(",", ".")) : null,
  }, { onConflict: "class_id,subject_id" });
  if (error) return { error: humanError(error) };
  revalidatePath(`/admin/classes/${classId}`);
  revalidatePath("/admin/matieres", "layout");
  return { ok: true, message: "Matière enregistrée pour la classe." };
}

export async function removeClassSubject(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const { error } = await supabase.from("class_subjects").delete().eq("id", str(f, "id")!).eq("school_id", schoolId);
  if (error) return { error: humanError(error) };
  revalidatePath(`/admin/classes/${str(f, "class_id")}`);
  revalidatePath("/admin/matieres", "layout");
  return { ok: true, message: "Matière retirée." };
}

/** Une matière reçoit toujours un code : celui saisi, sinon un code libre déduit de son nom. */
export async function saveSubject(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const id = str(f, "id"), name = str(f, "name"), typed = str(f, "code")?.toUpperCase();
  const fields: Record<string, string> = {};
  if (typed && !CODE_RE.test(typed)) fields.code = CODE_HELP;
  if (!name) fields.name = "Le nom est obligatoire.";
  if (Object.keys(fields).length) return fail(fields);
  const { data: all, error: e0 } = await supabase.from("subjects").select("id, code, name, archived").eq("school_id", schoolId);
  if (e0) return { error: humanError(e0) };
  const others = (all ?? []).filter((s) => s.id !== id);
  const renamed = all?.find((s) => s.id === id)?.name !== name;
  const same = renamed && normName(name!) ? others.find((s) => normName(s.name) === normName(name!)) : null;
  if (same) return fail({ name: `Cette matière existe déjà : ${same.name} (${same.code})${same.archived ? ", archivée" : ""}.` });
  const code = typed ?? subjectCode(name!, others.map((s) => s.code));
  const { error } = id
    ? await supabase.from("subjects").update({ code, name: name! }).eq("id", id).eq("school_id", schoolId)
    : await supabase.from("subjects").insert({ code, name: name!, school_id: schoolId });
  if (error) return error.code === "23505" ? fail({ code: "Ce code existe déjà." }) : { error: humanError(error) };
  revalidatePath("/admin/matieres", "layout");
  return { ok: true, message: id ? `Matière enregistrée, code ${code}.` : `${name} ajoutée avec le code ${code}.` };
}

export async function setSubjectArchived(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const archived = str(f, "archived") === "true";
  const { error } = await supabase.from("subjects").update({ archived }).eq("id", str(f, "id")!).eq("school_id", schoolId);
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/matieres", "layout");
  return { ok: true, message: archived ? "Archivée." : "Réactivée." };
}

// ------------------------------------------------------------------ Paramètres de l'établissement
export async function updateSchool(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const fields: Record<string, string> = {};
  if (!str(f, "name") || str(f, "name")!.length < 2) fields.name = "Nom obligatoire.";
  const email = str(f, "email");
  if (email && !EMAIL_RE.test(email)) fields.email = "Adresse e-mail invalide.";
  const logo = str(f, "logo_url");
  if (logo && !/^https:\/\//.test(logo)) fields.logo_url = "Adresse https:// d'une image.";
  const scale = Number(str(f, "grading_scale"));
  if (![10, 20, 100].includes(scale)) fields.grading_scale = "Barème 10, 20 ou 100.";
  if (Object.keys(fields).length) return fail(fields);
  const { error } = await supabase.from("schools").update({
    name: str(f, "name")!, address: str(f, "address"), city: str(f, "city"), phone: str(f, "phone"), email,
    logo_url: logo, school_type: str(f, "school_type") ?? "lycee", grading_scale: scale,
    period_type: str(f, "period_type") === "trimestre" ? "trimestre" : "semestre",
    use_ranking: f.get("use_ranking") === "on",
  }).eq("id", schoolId);
  if (error) return { error: humanError(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Paramètres enregistrés." };
}

export async function saveBranding(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const p = (str(f, "brand_primary") ?? "").toUpperCase(), s = (str(f, "brand_secondary") ?? "").toUpperCase();
  const fields: Record<string, string> = {};
  if (!HEX_RE.test(p)) fields.brand_primary = "Couleur au format #RRGGBB.";
  if (!HEX_RE.test(s)) fields.brand_secondary = "Couleur au format #RRGGBB.";
  const data = str(f, "logo_data"), mime = str(f, "logo_mime");
  if (data && (!/^[A-Za-z0-9+/=]+$/.test(data) || data.length > 400000 || !["image/png", "image/jpeg", "image/webp"].includes(mime ?? "")))
    fields.brand_primary = "Logo invalide ou trop lourd.";
  if (Object.keys(fields).length) return { error: Object.values(fields).join(" "), fields };
  const { error } = await supabase.from("schools").update({ brand_primary: p, brand_secondary: s }).eq("id", schoolId);
  if (error) return { error: humanError(error) };
  if (data) {
    const { error: e2 } = await supabase.from("school_logos").upsert({ school_id: schoolId, data, mime, updated_at: new Date().toISOString() });
    if (e2) return { error: humanError(e2) };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Identité visuelle enregistrée : elle s'applique à tous les espaces de l'établissement." };
}

export async function addYear(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const label = str(f, "label");
  const s = str(f, "starts_on"), e = str(f, "ends_on");
  const fields: Record<string, string> = {};
  if (!label || !/^\d{4}-\d{4}$/.test(label)) fields.label = "Format AAAA-AAAA (ex. 2027-2028).";
  if (!s) fields.starts_on = "Date de début obligatoire.";
  if (!e || (s && e <= s)) fields.ends_on = "La fin doit être après le début.";
  if (Object.keys(fields).length) return fail(fields);
  // La première année devient l'année en cours : sans elle, classes, notes et finances restent bloquées
  const { count } = await supabase.from("academic_years").select("*", { count: "exact", head: true }).eq("school_id", schoolId).eq("is_current", true);
  const { error } = await supabase.from("academic_years").insert({ school_id: schoolId, label: label!, starts_on: s!, ends_on: e!, is_current: count === 0 });
  if (error) return { error: humanError(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Année scolaire ajoutée." };
}

export async function setCurrentYear(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  await supabase.from("academic_years").update({ is_current: false }).eq("school_id", schoolId).eq("is_current", true);
  const { error } = await supabase.from("academic_years").update({ is_current: true }).eq("id", str(f, "id")!).eq("school_id", schoolId);
  if (error) return { error: humanError(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Année en cours modifiée." };
}

export async function addRef(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const kind = str(f, "kind");
  const name = str(f, "name");
  if (!name) return fail({ name: "Champ obligatoire." });
  let error;
  if (kind === "level") {
    ({ error } = await supabase.from("levels").insert({ school_id: schoolId, name, sort_order: Number(str(f, "sort_order") ?? 0) }));
  } else {
    const code = str(f, "code")?.toUpperCase();
    if (!code) return fail({ code: "Code obligatoire (ex. S1)." });
    ({ error } = await supabase.from("series").insert({ school_id: schoolId, code, name }));
  }
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/parametres");
  return { ok: true, message: "Ajouté." };
}

/** Cycle d'études d'un niveau (après le bac) : la lettre de l'identifiant de ses étudiants. */
export async function setLevelCycle(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const { error } = await supabase.from("levels").update({ cycle: str(f, "cycle") }).eq("id", str(f, "id")!).eq("school_id", schoolId);
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/parametres");
  return { ok: true, message: "Cycle enregistré." };
}

export async function deleteRef(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const table = str(f, "kind") === "level" ? "levels" : "series";
  const { error } = await supabase.from(table).delete().eq("id", str(f, "id")!).eq("school_id", schoolId);
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/parametres");
  return { ok: true, message: "Supprimé." };
}

// ------------------------------------------------------------------ Équipe administrative
const direction = () => requireRole("admin", ["direction"]);

export async function addStaff(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId, user } = await direction();
  if (await isDemoUser()) return { error: DEMO_BLOCKED };
  const email = str(f, "email")?.toLowerCase();
  const name = str(f, "full_name");
  const title = str(f, "staff_title");
  const fields: Record<string, string> = {};
  if (!name) fields.full_name = "Nom complet obligatoire.";
  if (!email || !EMAIL_RE.test(email)) fields.email = "Adresse e-mail valide obligatoire.";
  if (!title) fields.staff_title = "Choisissez une fonction.";
  const access = str(f, "staff_role");
  if (!isStaffRole(access)) fields.staff_role = "Choisissez un accès.";
  if (email && email === user.email) fields.email = "C'est votre propre adresse.";
  if (Object.keys(fields).length) return fail(fields);
  const pwd = tempPassword();
  const res = await createLogin(supabase, schoolId, { email: email!, password: pwd, fullName: name!, civility: civ(f) });
  if ("error" in res) return { error: "Création du compte impossible : " + res.error };
  const userId = res.userId;
  const secret = res.created ? pwd : undefined;
  const { error } = await supabase.from("memberships").upsert(
    { school_id: schoolId, user_id: userId, role: "admin", staff_title: title, staff_role: access, active: true }, { onConflict: "school_id,user_id,role" });
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/utilisateurs");
  return secret
    ? { ok: true, message: `Compte créé. Identifiant de connexion : ${await staffLogin(supabase, schoolId, userId, "admin")}.`, secret }
    : { ok: true, message: `Compte existant ${email} ajouté à l'équipe.` };
}

export async function setMembershipActive(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId, user } = await direction();
  if (await isDemoUser()) return { error: DEMO_BLOCKED };
  const id = str(f, "id")!;
  const active = str(f, "active") === "true";
  const { data: m } = await supabase.from("memberships").select("user_id").eq("id", id).single();
  if (m?.user_id === user.id && !active) return { error: "Vous ne pouvez pas désactiver votre propre accès." };
  const { error } = await supabase.from("memberships").update({ active }).eq("id", id).eq("school_id", schoolId);
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/utilisateurs");
  return { ok: true, message: active ? "Accès réactivé." : "Accès désactivé." };
}

export async function setStaffRole(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId, user } = await direction();
  if (await isDemoUser()) return { error: DEMO_BLOCKED };
  const access = str(f, "staff_role");
  if (!isStaffRole(access)) return { error: "Accès inconnu." };
  const { data, error } = await supabase.from("memberships").update({ staff_role: access })
    .eq("id", str(f, "id")!).eq("school_id", schoolId).eq("role", "admin").neq("user_id", user.id).select("id");
  if (error) return { error: humanError(error) };
  if (!data.length) return { error: "Cet accès ne peut pas être modifié." };
  revalidatePath("/admin/utilisateurs");
  return { ok: true, message: `Accès : ${STAFF_LABEL[access]}.` };
}
