"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DEMO_BLOCKED, isDemoUser, requireRole, type ActionState } from "@/lib/auth";
import { humanError, str, tempPassword } from "@/lib/format";
import { classOptions, currentYear } from "@/lib/school";
import { createServiceClient } from "@/lib/supabase/server";
import { COEFS, ONBOARDING_STEPS, SUBJECTS, TEMPLATES } from "@/lib/templates";

const admin = () => requireRole("admin");

/** Passe à l'étape suivante et mémorise la progression (reprise possible plus tard). */
export async function goToStep(f: FormData) {
  const { supabase, schoolId } = await admin();
  const next = Math.min(ONBOARDING_STEPS.length, Math.max(1, Number(f.get("step"))));
  const { data: s } = await supabase.from("schools").select("onboarding_step").eq("id", schoolId).single();
  if ((s?.onboarding_step ?? 1) < next) await supabase.from("schools").update({ onboarding_step: next }).eq("id", schoolId);
  redirect(`/admin/configuration?etape=${next}`);
}

export async function finishOnboarding() {
  const { supabase, schoolId } = await admin();
  await supabase.from("schools").update({ onboarding_done: true, onboarding_step: ONBOARDING_STEPS.length }).eq("id", schoolId);
  redirect("/admin?bienvenue=1");
}

export async function saveSchoolInfo(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const fields: Record<string, string> = {};
  if (!str(f, "name")) fields.name = "Nom obligatoire.";
  const email = str(f, "email");
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fields.email = "E-mail invalide.";
  const logo = str(f, "logo_url");
  if (f.has("logo_url") && logo && !/^https:\/\//.test(logo)) fields.logo_url = "Adresse https:// d'une image.";
  if (Object.keys(fields).length) return { error: "Certains champs sont à corriger.", fields };
  const row: Record<string, unknown> = {};
  for (const k of ["name", "address", "city", "phone", "email", "school_type", "logo_url"]) if (f.has(k)) row[k] = str(f, k);
  const { error } = await supabase.from("schools").update(row).eq("id", schoolId);
  if (error) return { error: humanError(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Enregistré." };
}

export async function applyStructureTemplate(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const t = TEMPLATES[str(f, "template") === "college" ? "college" : "lycee"];
  const { error: e1 } = await supabase.from("levels").upsert(t.levels.map(([name, sort_order]) => ({ school_id: schoolId, name, sort_order })), { onConflict: "school_id,name", ignoreDuplicates: true });
  const { error: e2 } = t.series.length
    ? await supabase.from("series").upsert(t.series.map(([code, name]) => ({ school_id: schoolId, code, name })), { onConflict: "school_id,code", ignoreDuplicates: true })
    : { error: null };
  if (e1 || e2) return { error: humanError(e1 ?? e2) };
  revalidatePath("/admin/configuration");
  return { ok: true, message: "Niveaux et séries ajoutés (les éléments déjà présents sont conservés)." };
}

export async function applySubjectsTemplate(): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const { error } = await supabase.from("subjects").upsert(SUBJECTS.map(([code, name]) => ({ school_id: schoolId, code, name })), { onConflict: "school_id,code", ignoreDuplicates: true });
  if (error) return { error: humanError(error) };
  // Coefficients indicatifs pour les classes qui n'ont encore aucune matière
  const year = await currentYear(supabase, schoolId);
  const [{ data: subjects }, { data: classes }, { data: existing }] = await Promise.all([
    supabase.from("subjects").select("id, code").eq("school_id", schoolId),
    supabase.from("classes").select("id, series(code)").eq("school_id", schoolId).eq("academic_year_id", year?.id ?? ""),
    supabase.from("class_subjects").select("class_id").eq("school_id", schoolId),
  ]);
  const used = new Set((existing ?? []).map((x) => x.class_id));
  const byCode = new Map((subjects ?? []).map((s) => [s.code, s.id]));
  const rows = (classes ?? []).filter((c) => !used.has(c.id)).flatMap((c) => {
    const serie = (c.series as unknown as { code: string } | null)?.code ?? "";
    return Object.entries(COEFS[serie] ?? COEFS[""]).filter(([code]) => byCode.has(code))
      .map(([code, coefficient]) => ({ school_id: schoolId, class_id: c.id, subject_id: byCode.get(code)!, coefficient }));
  });
  if (rows.length) {
    const { error: e2 } = await supabase.from("class_subjects").insert(rows);
    if (e2) return { error: humanError(e2) };
  }
  revalidatePath("/admin/configuration");
  return { ok: true, message: `Matières standard ajoutées${rows.length ? ` et coefficients indicatifs appliqués à ${new Set(rows.map((r) => r.class_id)).size} classe(s)` : ""}. Tout reste modifiable.` };
}

export async function quickAddClass(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const year = await currentYear(supabase, schoolId);
  if (!year) return { error: "Définissez d'abord l'année scolaire en cours (étape 3)." };
  const fields: Record<string, string> = {};
  if (!str(f, "name")) fields.name = "Nom obligatoire.";
  if (!str(f, "level_id")) fields.level_id = "Choisissez un niveau.";
  if (Object.keys(fields).length) return { error: "Certains champs sont à corriger.", fields };
  const { error } = await supabase.from("classes").insert({
    school_id: schoolId, academic_year_id: year.id, name: str(f, "name")!, level_id: str(f, "level_id")!, series_id: str(f, "series_id"),
    room: str(f, "room"), capacity: str(f, "capacity") ? Number(str(f, "capacity")) : null,
  });
  if (error) return error.code === "23505" ? { error: "Une classe porte déjà ce nom.", fields: { name: "Nom déjà utilisé." } } : { error: humanError(error) };
  revalidatePath("/admin/configuration");
  return { ok: true, message: "Classe créée." };
}

export async function quickAddTeacher(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await admin();
  const fields: Record<string, string> = {};
  if (!str(f, "first_name")) fields.first_name = "Obligatoire.";
  if (!str(f, "last_name")) fields.last_name = "Obligatoire.";
  const email = str(f, "email");
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fields.email = "E-mail invalide.";
  if (Object.keys(fields).length) return { error: "Certains champs sont à corriger.", fields };
  const { error } = await supabase.from("teachers").insert({
    school_id: schoolId, first_name: str(f, "first_name")!, last_name: str(f, "last_name")!, specialty: str(f, "specialty"),
    phone: str(f, "phone"), email: email?.toLowerCase() ?? null,
  });
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/configuration");
  return { ok: true, message: "Enseignant ajouté." };
}

export type Credential = { name: string; role: string; login: string; password: string | null; note?: string };
export type CredState = ActionState & { creds?: Credential[]; className?: string };

function slug(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "");
}

/**
 * Étape 8 du parcours : crée en une fois les accès des élèves d'une classe et de leurs parents.
 * Renvoie une fiche d'identifiants à imprimer (aucun SMS n'est envoyé tant que le service n'est pas connecté).
 */
export async function generateClassAccounts(_: CredState, f: FormData): Promise<CredState> {
  const { supabase, schoolId } = await admin();
  if (await isDemoUser()) return { error: DEMO_BLOCKED };
  const classId = str(f, "class_id");
  if (!classId) return { error: "Choisissez une classe." };
  const withParents = f.get("parents") === "on";
  const classes = await classOptions(supabase, schoolId);
  const cls = classes.find((c) => c.id === classId);
  if (!cls) return { error: "Classe introuvable." };
  const { data: enr } = await supabase.from("enrollments")
    .select("students(id, matricule, first_name, last_name, email, user_id, student_parents(parents(id, first_name, last_name, email, user_id)))")
    .eq("class_id", classId).eq("status", "actif");
  const svc = createServiceClient();
  const creds: Credential[] = [];

  async function ensure(kind: "student" | "parent", p: { id: string; first_name: string; last_name: string; email: string | null; user_id: string | null; matricule?: string }) {
    if (p.user_id) return;
    let userId: string | null = null;
    if (p.email) userId = ((await svc.rpc("user_id_by_email", { p_email: p.email })).data as string | null) ?? null;
    let password: string | null = null;
    let login = p.email ?? "";
    if (!userId) {
      const base = kind === "student" ? slug(p.matricule!) : slug(`${p.first_name}.${p.last_name}`);
      let username = base.slice(0, 34);
      for (let i = 2; i < 50; i++) {
        const { data: taken } = await svc.from("profiles").select("id").eq("username", username).maybeSingle();
        if (!taken) break;
        username = `${base.slice(0, 34)}${i}`;
      }
      password = tempPassword();
      const { data, error } = await svc.auth.admin.createUser({
        email: p.email ?? `${username}@comptes.ecoleconnect.invalid`, password, email_confirm: true,
        user_metadata: { full_name: `${p.first_name} ${p.last_name}`, username },
      });
      if (error) { creds.push({ name: `${p.first_name} ${p.last_name}`, role: kind, login: "—", password: null, note: "Échec : " + error.message }); return; }
      userId = data.user.id;
      login = username;
    }
    await supabase.from("memberships").upsert({ school_id: schoolId, user_id: userId, role: kind, active: true }, { onConflict: "school_id,user_id,role" });
    await supabase.from(kind === "student" ? "students" : "parents").update({ user_id: userId }).eq("id", p.id);
    creds.push({ name: `${p.first_name} ${p.last_name.toUpperCase()}`, role: kind === "student" ? "Élève" : "Parent", login, password,
      note: password ? undefined : "Compte existant rattaché (mot de passe inchangé)" });
  }

  type P = { id: string; first_name: string; last_name: string; email: string | null; user_id: string | null };
  for (const e of enr ?? []) {
    const s = e.students as unknown as P & { matricule: string; student_parents: { parents: P }[] };
    await ensure("student", s);
    if (withParents) for (const sp of s.student_parents ?? []) await ensure("parent", sp.parents);
  }
  return {
    ok: true, className: cls.name, creds,
    message: creds.length ? `${creds.length} accès créé(s) pour ${cls.name}.` : `Tous les élèves${withParents ? " et parents" : ""} de ${cls.name} ont déjà un accès.`,
  };
}

// ------------------------------------------------------------------ Assistance (établissement → ÉcoleConnect)
export async function createTicket(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId, user } = await admin();
  const fields: Record<string, string> = {};
  if ((str(f, "subject") ?? "").length < 3) fields.subject = "Objet trop court.";
  if ((str(f, "message") ?? "").length < 5) fields.message = "Décrivez votre demande.";
  if (Object.keys(fields).length) return { error: "Certains champs sont à corriger.", fields };
  const { error } = await supabase.from("support_tickets").insert({
    school_id: schoolId, created_by: user.id, subject: str(f, "subject")!, message: str(f, "message")!,
    priority: ["basse", "normale", "urgente"].includes(str(f, "priority") ?? "") ? str(f, "priority") : "normale",
  });
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/assistance");
  return { ok: true, message: "Votre demande a été transmise à l'équipe ÉcoleConnect." };
}
