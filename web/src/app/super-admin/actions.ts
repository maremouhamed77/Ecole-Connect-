"use server";
import { createLogin, staffLogin } from "@/lib/accounts";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSuperAdmin, type ActionState } from "@/lib/auth";
import { humanError, str, tempPassword } from "@/lib/format";

const fail = (fields: Record<string, string>): ActionState => ({ error: "Certains champs sont à corriger.", fields });

type Provision = { name: string; code: string; city?: string | null; address?: string | null; school_type?: string | null; plan_id?: string | null;
  adminEmail: string; adminName: string; adminTitle?: string | null; phone?: string | null; email?: string | null; beta?: boolean };

/**
 * Crée l'établissement et le compte du premier administrateur. L'année scolaire et les niveaux sont créés
 * par l'établissement lui-même (components/setup-structure.tsx) : la base interdit au Super Admin d'y écrire.
 */
async function provisionSchool(supabase: Awaited<ReturnType<typeof requireSuperAdmin>>["supabase"], v: Provision) {
  const { data: settings } = await supabase.from("platform_settings").select("trial_days").single();
  const trialEnd = new Date(Date.now() + (v.beta ? 90 : settings?.trial_days ?? 30) * 864e5).toISOString().slice(0, 10);
  const { data: school, error } = await supabase.from("schools").insert({
    name: v.name, code: v.code, city: v.city ?? "Dakar", address: v.address ?? null, phone: v.phone ?? null, email: v.email ?? null,
    school_type: v.school_type ?? "lycee", plan_id: v.plan_id ?? null, status: "essai", trial_ends_on: trialEnd,
    ...(v.beta && { beta: true, is_demo: true }), // école d'essai : données fictives, code de la série 9001+
  }).select("id").single();
  if (error) return { error };
  const pwd = tempPassword();
  const res = await createLogin(supabase, school.id, { email: v.adminEmail, password: pwd, fullName: v.adminName });
  if ("error" in res) return { error: { message: "Établissement créé, mais le compte administrateur a échoué : " + res.error }, schoolId: school.id };
  const userId = res.userId;
  const secret = res.created ? pwd : undefined;
  const { error: mErr } = await supabase.from("memberships").insert({ school_id: school.id, user_id: userId, role: "admin", staff_title: v.adminTitle ?? "Proviseur", staff_role: "direction" });
  if (mErr) return { error: mErr, schoolId: school.id };
  // En cas d'échec, l'école d'essai reste vide et se remplit depuis la page « Version bêta »
  const filled = v.beta ? await supabase.rpc("fill_beta_school", { p_school: school.id }) : null;
  return { schoolId: school.id as string, secret, trialEnd, note: filled ? (filled.error ? ` Les élèves fictifs n'ont pas été ajoutés (${filled.error.message}) : touchez « Remplir ».` : ` ${filled.data} élèves fictifs ajoutés.`) : "", login: await staffLogin(supabase, school.id, userId, "admin") };
}

function validateProvision(f: FormData) {
  const fields: Record<string, string> = {};
  const name = str(f, "name"), code = str(f, "code")?.toUpperCase();
  const adminEmail = str(f, "admin_email")?.toLowerCase(), adminName = str(f, "admin_name");
  if (!name || name.length < 2) fields.name = "Nom obligatoire.";
  if (!code || !/^[A-Z0-9-]{2,20}$/.test(code)) fields.code = "2 à 20 caractères : lettres majuscules, chiffres, tirets.";
  if (!adminEmail || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(adminEmail)) fields.admin_email = "E-mail du chef d'établissement obligatoire.";
  if (!adminName) fields.admin_name = "Nom obligatoire.";
  return { fields, v: { name: name!, code: code!, adminEmail: adminEmail!, adminName: adminName!, city: str(f, "city"), address: str(f, "address"),
    school_type: str(f, "school_type"), plan_id: str(f, "plan_id"), adminTitle: str(f, "admin_title"), phone: str(f, "phone"), email: str(f, "email"), beta: str(f, "beta") === "1" } };
}

function provisionMessage(name: string, login?: string | null, trialEnd?: string) {
  return `Établissement « ${name} » créé (essai jusqu'au ${trialEnd?.split("-").reverse().join("/")}). Identifiant de la direction : ${login ?? "voir la fiche"}. ` +
    "Transmettez ces identifiants à l'établissement : la direction ouvre le site, touche « Créer un compte » pour choisir son mot de passe (l'envoi automatique par e-mail sera actif une fois le service d'e-mail configuré).";
}

export async function createSchool(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireSuperAdmin();
  const { fields, v } = validateProvision(f);
  if (Object.keys(fields).length) return fail(fields);
  const r = await provisionSchool(supabase, v);
  if (r.error) return "code" in r.error && r.error.code === "23505" ? fail({ code: "Ce code est déjà utilisé." }) : { error: humanError(r.error as { message: string }) };
  revalidatePath("/super-admin", "layout");
  return { ok: true, message: provisionMessage(v.name, r.login, r.trialEnd) + (r.note ?? ""), secret: r.secret };
}

/** Étape 5 du parcours : la demande validée devient un établissement en essai. */
export async function convertLead(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireSuperAdmin();
  const leadId = str(f, "lead_id")!;
  const { data: lead } = await supabase.from("leads").select("*").eq("id", leadId).single();
  if (!lead) return { error: "Demande introuvable." };
  if (lead.school_id) return { error: "Cette demande a déjà été convertie." };
  const { fields, v } = validateProvision(f);
  if (Object.keys(fields).length) return fail(fields);
  const r = await provisionSchool(supabase, { ...v, phone: lead.phone, email: lead.email });
  if (r.error) return "code" in r.error && r.error.code === "23505" ? fail({ code: "Ce code est déjà utilisé." }) : { error: humanError(r.error as { message: string }) };
  await supabase.from("leads").update({ status: "convertie", school_id: r.schoolId, updated_at: new Date().toISOString() }).eq("id", leadId);
  return { ok: true, message: provisionMessage(v.name, r.login, r.trialEnd) + (r.note ?? ""), secret: r.secret };
}

export async function updateLead(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireSuperAdmin();
  const status = str(f, "status");
  if (!["nouvelle", "en_attente", "demo_programmee", "refusee"].includes(status ?? "")) return fail({ status: "Statut invalide." });
  const demoAt = str(f, "demo_at");
  if (status === "demo_programmee" && !demoAt) return fail({ demo_at: "Indiquez la date de la démonstration." });
  const { error } = await supabase.from("leads").update({
    status, demo_at: demoAt ? new Date(demoAt).toISOString() : null, internal_notes: str(f, "internal_notes"), updated_at: new Date().toISOString(),
  }).eq("id", str(f, "id")!).is("school_id", null);
  if (error) return { error: humanError(error) };
  revalidatePath("/super-admin", "layout");
  return { ok: true, message: "Demande mise à jour." };
}

// ------------------------------------------------------------------ Factures (paiements saisis manuellement)
export async function createInvoice(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireSuperAdmin();
  const fields: Record<string, string> = {};
  const school = str(f, "school_id"), start = str(f, "period_start"), end = str(f, "period_end"), due = str(f, "due_on");
  const amount = Number(str(f, "amount_xof"));
  if (!school) fields.school_id = "Choisissez un établissement.";
  if (!start) fields.period_start = "Obligatoire.";
  if (!end || (start && end < start)) fields.period_end = "Fin après le début.";
  if (!due) fields.due_on = "Obligatoire.";
  if (!(amount >= 0)) fields.amount_xof = "Montant invalide.";
  if (Object.keys(fields).length) return fail(fields);
  const { data: seq } = await supabase.rpc("super_next_invoice_number");
  const { error } = await supabase.from("invoices").insert({
    school_id: school, number: seq as string, label: str(f, "label") ?? "Abonnement ÉcoleConnect",
    period_start: start, period_end: end, due_on: due, amount_xof: Math.round(amount),
  });
  if (error) return { error: humanError(error) };
  revalidatePath("/super-admin/factures");
  return { ok: true, message: `Facture ${seq} créée.` };
}

export async function recordPayment(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireSuperAdmin();
  const method = str(f, "payment_method");
  if (!method) return fail({ payment_method: "Mode de paiement obligatoire." });
  const { error } = await supabase.from("invoices").update({
    status: "payee", paid_on: str(f, "paid_on") ?? new Date().toISOString().slice(0, 10), payment_method: method, payment_reference: str(f, "payment_reference"),
  }).eq("id", str(f, "id")!).eq("status", "a_payer");
  if (error) return { error: humanError(error) };
  revalidatePath("/super-admin", "layout");
  return { ok: true, message: "Paiement enregistré." };
}

export async function cancelInvoice(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireSuperAdmin();
  const { error } = await supabase.from("invoices").update({ status: "annulee" }).eq("id", str(f, "id")!).eq("status", "a_payer");
  if (error) return { error: humanError(error) };
  revalidatePath("/super-admin/factures");
  return { ok: true, message: "Facture annulée." };
}

export async function respondTicket(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireSuperAdmin();
  const status = str(f, "status");
  if (!["ouvert", "en_cours", "resolu"].includes(status ?? "")) return fail({ status: "Statut invalide." });
  const response = str(f, "response");
  const { error } = await supabase.from("support_tickets").update({
    status, response, responded_at: response ? new Date().toISOString() : null,
  }).eq("id", str(f, "id")!);
  if (error) return { error: humanError(error) };
  revalidatePath("/super-admin/assistance");
  return { ok: true, message: "Ticket mis à jour." };
}

export async function updateSubscription(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireSuperAdmin();
  const id = str(f, "id")!;
  const status = str(f, "status");
  if (!["essai", "actif", "expire", "suspendu"].includes(status ?? "")) return fail({ status: "Statut invalide." });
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
  const features = (str(f, "features") ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
  const row = {
    features, highlighted: f.get("highlighted") === "on", sort_order: Number(str(f, "sort_order") ?? 0),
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
