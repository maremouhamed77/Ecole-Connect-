"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ActionState } from "@/lib/auth";
import { str } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { CONTEXT_COOKIE } from "@/lib/supabase/cookies";

const TYPES = ["college", "lycee", "superieur", "formation_pro", "autre"];
const PLANS = ["petit", "moyen", "grand"];

/** Inscription en libre-service d'un établissement : compte du chef d'établissement + école en attente de confirmation. */
export async function signUpSchool(_: ActionState, f: FormData): Promise<ActionState> {
  if (str(f, "website")) return { ok: true, message: "Merci." }; // piège à robots
  const fields: Record<string, string> = {};
  const name = str(f, "school_name"), fullName = str(f, "full_name"), phone = str(f, "phone");
  const email = str(f, "email")?.toLowerCase(), pwd = String(f.get("password") ?? "");
  const type = str(f, "school_type") ?? "lycee", plan = str(f, "plan") ?? "petit";
  if (!name || name.length < 2) fields.school_name = "Indiquez le nom de l'établissement.";
  if (!fullName) fields.full_name = "Indiquez votre nom.";
  if (!["M", "Mme"].includes(str(f, "civility") ?? "")) fields.civility = "Choisissez Monsieur ou Madame.";
  if (!phone || !/^\+?[0-9 .\-()]{7,24}$/.test(phone)) fields.phone = "Numéro invalide (ex. 77 123 45 67).";
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fields.email = "Adresse e-mail invalide.";
  else if (email.endsWith("@demo.ecoleconnect.test")) fields.email = "Utilisez votre propre adresse e-mail.";
  if (pwd.length < 8 || !/[0-9]/.test(pwd) || !/[A-Za-z]/.test(pwd)) fields.password = "8 caractères minimum, avec au moins une lettre et un chiffre.";
  if (!TYPES.includes(type)) fields.school_type = "Type invalide.";
  if (!PLANS.includes(plan)) fields.plan = "Formule invalide.";
  if (f.get("consent") !== "on") fields.consent = "Votre accord est nécessaire.";
  if (Object.keys(fields).length) return { error: "Certains champs sont à corriger.", fields };

  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const supabase = await createClient();
  const pending = { name, city: str(f, "city") ?? "Dakar", type, plan, phone, title: str(f, "title") };
  const { data, error } = await supabase.auth.signUp({
    email: email!, password: pwd,
    options: { emailRedirectTo: `${origin}/auth/callback?next=/bienvenue`, data: { full_name: fullName, civility: ["M", "Mme"].includes(str(f, "civility") ?? "") ? str(f, "civility") : null, pending_school: pending } },
  });
  if (error) {
    if (/registered|already/i.test(error.message))
      return { error: "Un compte existe déjà avec cette adresse. Connectez-vous, ou utilisez « Mot de passe oublié ».", fields: { email: "Adresse déjà utilisée." } };
    if (/password/i.test(error.message)) return { error: "Mot de passe refusé : choisissez-en un plus long et moins courant.", fields: { password: error.message } };
    // L'e-mail de confirmation n'a pas pu partir : la demande est gardée pour que l'équipe active l'espace.
    await supabase.rpc("submit_lead", {
      p_kind: "inscription", p_school_name: name, p_contact_name: fullName, p_contact_role: pending.title, p_phone: phone, p_email: email,
      p_student_count: null, p_school_type: type, p_city: pending.city, p_plan_code: plan,
      p_message: "Inscription en libre-service : l'e-mail de confirmation n'a pas pu être envoyé (" + error.message.slice(0, 120) + ").",
    });
    return { ok: true, message: "Votre inscription est enregistrée. L'équipe ÉcoleConnect vous contacte très vite pour activer votre espace d'essai." };
  }
  if (data.session) redirect("/bienvenue");
  redirect(`/inscription/ecole/verifier?email=${encodeURIComponent(email!)}`);
}

/** Après confirmation de l'e-mail : crée l'établissement en essai et ouvre son espace d'administration. */
export async function createMySchool() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_trial_school");
  if (error || !data) redirect("/bienvenue?erreur=1");
  (await cookies()).set(CONTEXT_COOKIE, `${data}:admin`, { httpOnly: true, sameSite: "lax", path: "/" });
  redirect("/admin");
}
