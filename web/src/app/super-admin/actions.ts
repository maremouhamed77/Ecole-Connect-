"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSuperAdmin, type ActionState } from "@/lib/auth";
import { humanError, str, tempPassword } from "@/lib/format";
import { createServiceClient } from "@/lib/supabase/server";

const fail = (fields: Record<string, string>): ActionState => ({ error: "Certains champs sont à corriger.", fields });

export async function createSchool(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireSuperAdmin();
  const name = str(f, "name");
  const code = str(f, "code")?.toUpperCase();
  const adminEmail = str(f, "admin_email")?.toLowerCase();
  const adminName = str(f, "admin_name");
  const fields: Record<string, string> = {};
  if (!name || name.length < 2) fields.name = "Nom obligatoire.";
  if (!code || !/^[A-Z0-9-]{2,20}$/.test(code)) fields.code = "2 à 20 caractères : lettres majuscules, chiffres, tirets.";
  if (!adminEmail || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(adminEmail)) fields.admin_email = "E-mail du chef d'établissement obligatoire.";
  if (!adminName) fields.admin_name = "Nom obligatoire.";
  if (Object.keys(fields).length) return fail(fields);

  const { data: settings } = await supabase.from("platform_settings").select("trial_days").single();
  const trialEnd = new Date(Date.now() + (settings?.trial_days ?? 30) * 864e5).toISOString().slice(0, 10);
  const { data: school, error } = await supabase.from("schools").insert({
    name: name!, code: code!, city: str(f, "city") ?? "Dakar", address: str(f, "address"),
    school_type: str(f, "school_type") ?? "lycee", plan_id: str(f, "plan_id"), status: "essai", trial_ends_on: trialEnd,
  }).select("id").single();
  if (error) return error.code === "23505" ? fail({ code: "Ce code est déjà utilisé." }) : { error: humanError(error) };

  // Structure de départ : année scolaire en cours (modifiable ensuite par l'établissement)
  const y = new Date().getMonth() >= 7 ? new Date().getFullYear() : new Date().getFullYear() - 1;
  const svc = createServiceClient();
  await svc.from("academic_years").insert({ school_id: school.id, label: `${y}-${y + 1}`, starts_on: `${y}-10-01`, ends_on: `${y + 1}-07-31`, is_current: true });

  const { data: existing } = await svc.rpc("user_id_by_email", { p_email: adminEmail });
  let userId = existing as string | null;
  let secret: string | undefined;
  if (!userId) {
    secret = tempPassword();
    const { data, error: e } = await svc.auth.admin.createUser({ email: adminEmail!, password: secret, email_confirm: true, user_metadata: { full_name: adminName } });
    if (e) return { error: "Établissement créé, mais le compte administrateur a échoué : " + e.message };
    userId = data.user.id;
  }
  const { error: mErr } = await supabase.from("memberships").insert({
    school_id: school.id, user_id: userId, role: "admin", staff_title: str(f, "admin_title") ?? "Proviseur",
  });
  if (mErr) return { error: humanError(mErr) };
  revalidatePath("/super-admin", "layout");
  return {
    ok: true,
    message: `Établissement « ${name} » créé (essai jusqu'au ${trialEnd.split("-").reverse().join("/")}). Compte administrateur : ${adminEmail}.`,
    secret,
  };
}

export async function updateSubscription(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireSuperAdmin();
  const id = str(f, "id")!;
  const status = str(f, "status");
  if (!["essai", "actif", "suspendu"].includes(status ?? "")) return fail({ status: "Statut invalide." });
  const s = str(f, "subscription_starts_on"), e = str(f, "subscription_ends_on");
  if (s && e && e <= s) return fail({ subscription_ends_on: "La fin doit être après le début." });
  const { error } = await supabase.from("schools").update({
    status, plan_id: str(f, "plan_id"), trial_ends_on: str(f, "trial_ends_on"),
    subscription_starts_on: s, subscription_ends_on: e,
  }).eq("id", id);
  if (error) return { error: humanError(error) };
  revalidatePath(`/super-admin/etablissements/${id}`);
  return { ok: true, message: "Abonnement mis à jour." };
}

export async function setSchoolStatus(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireSuperAdmin();
  const id = str(f, "id")!;
  const status = str(f, "status")!;
  const { error } = await supabase.from("schools").update({ status }).eq("id", id);
  if (error) return { error: humanError(error) };
  revalidatePath("/super-admin", "layout");
  return { ok: true, message: status === "suspendu" ? "Établissement suspendu." : "Établissement réactivé." };
}

export async function savePlan(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireSuperAdmin();
  const id = str(f, "id");
  const fields: Record<string, string> = {};
  const price = str(f, "monthly_price_xof");
  const max = str(f, "max_students");
  if (!str(f, "name")) fields.name = "Nom obligatoire.";
  if (!id && !/^[a-z0-9-]{2,20}$/.test(str(f, "code") ?? "")) fields.code = "Code en minuscules (ex. premium).";
  if (price && !(Number(price) >= 0)) fields.monthly_price_xof = "Montant invalide.";
  if (max && !(Number(max) > 0)) fields.max_students = "Nombre invalide.";
  if (Object.keys(fields).length) return fail(fields);
  const row = {
    name: str(f, "name")!, monthly_price_xof: price ? Math.round(Number(price)) : null, max_students: max ? Number(max) : null,
    description: str(f, "description"), active: f.get("active") === "on" || !id,
  };
  const { error } = id
    ? await supabase.from("plans").update(row).eq("id", id)
    : await supabase.from("plans").insert({ ...row, code: str(f, "code")! });
  if (error) return { error: humanError(error) };
  revalidatePath("/super-admin/abonnements");
  return { ok: true, message: "Formule enregistrée." };
}

export async function saveTrialDays(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireSuperAdmin();
  const n = Number(str(f, "trial_days"));
  if (!(n >= 0 && n <= 365)) return fail({ trial_days: "Entre 0 et 365 jours." });
  const { error } = await supabase.from("platform_settings").update({ trial_days: n }).eq("id", true);
  if (error) return { error: humanError(error) };
  revalidatePath("/super-admin/abonnements");
  return { ok: true, message: "Durée d'essai enregistrée." };
}

export async function openSupport(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireSuperAdmin();
  const school = str(f, "school_id");
  const reason = str(f, "reason") ?? "";
  if (!school) return fail({ school_id: "Choisissez un établissement." });
  if (reason.length < 10) return fail({ reason: "Justification obligatoire (10 caractères minimum, ex. n° de ticket)." });
  const { error } = await supabase.rpc("open_support_access", { p_school: school, p_reason: reason, p_hours: Number(str(f, "hours") ?? 1) });
  if (error) return { error: humanError(error) };
  redirect(`/super-admin/acces-support/${school}`);
}
