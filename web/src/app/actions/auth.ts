"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CONTEXT_COOKIE, REMEMBER_COOKIE } from "@/lib/supabase/cookies";
import { DEMO_BLOCKED, homeFor, isDemoUser, type ActionState } from "@/lib/auth";
import { str } from "@/lib/format";
import { prefixOf } from "@/lib/identifiants";

const GENERIC = "Identifiant ou mot de passe incorrect. Après 10 essais, le compte est bloqué pendant 10 minutes.";
const NO_EMAIL = "On se connecte avec un identifiant, pas avec une adresse e-mail. Il est remis par votre établissement.";
const SAME_PASSWORD = "Les deux parents/tuteurs ont le même mot de passe. Demandez à l'établissement d'en changer un, puis choisissez des mots de passe différents.";
const NO_PREFIX = "Saisissez l'identifiant complet : il commence par ELV, ETU, PAR, PROF ou ADM.";

type Found = { email: string; legacy: boolean; ctx: string | null } | { error: string };
/**
 * Retrouve le compte d'un identifiant (ELV-…, PAR-…, PROF-…, ADM-…) et l'espace que son préfixe ouvre. La base ne répond
 * que si le mot de passe est juste (fonction login_lookup) : aucune clé de service, et rien ne dit si un identifiant existe.
 */
async function findAccount(identifier: string, password: string, wrong: string): Promise<Found> {
  const mail = identifier.includes("@");
  if (!mail && !prefixOf(identifier)) return { error: NO_PREFIX };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("login_lookup", { p_login: identifier, p_password: password });
  const r = data as { email: string; legacy: boolean; ctx?: string | null; ambiguous?: boolean } | null;
  if (error) console.error("login_lookup", error.message);
  if (error || !r) return { error: mail ? NO_EMAIL : wrong };
  if (r.ambiguous) return { error: SAME_PASSWORD };
  return { email: r.email, legacy: r.legacy, ctx: r.ctx ?? null };
}

/** Ouvre directement l'espace de l'identifiant. Un compte d'avant les identifiants découvre d'abord le sien. */
async function openSpace(found: { legacy: boolean; ctx: string | null }): Promise<never> {
  if (found.legacy) redirect("/mon-identifiant");
  if (found.ctx === "super") redirect("/super-admin");
  if (found.ctx) (await cookies()).set(CONTEXT_COOKIE, found.ctx, { httpOnly: true, sameSite: "lax", path: "/" });
  redirect("/espace");
}

export async function login(_: ActionState, form: FormData): Promise<ActionState> {
  const identifier = str(form, "identifier")?.toLowerCase();
  const password = (form.get("password") as string) ?? "";
  const remember = form.get("remember") === "on";
  const fields: Record<string, string> = {};
  if (!identifier) fields.identifier = "Saisissez votre identifiant.";
  if (!password) fields.password = "Saisissez votre mot de passe.";
  if (Object.keys(fields).length) return { error: "Veuillez compléter le formulaire.", fields };

  const found = await findAccount(identifier!, password, GENERIC);
  if ("error" in found) return { error: found.error };

  const store = await cookies();
  store.set(REMEMBER_COOKIE, remember ? "1" : "0", {
    httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production",
    ...(remember ? { maxAge: 60 * 60 * 24 * 30 } : {}),
  });
  store.delete(CONTEXT_COOKIE);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: found.email, password });
  if (error) return { error: error.message.includes("Invalid") ? GENERIC : "Connexion impossible : " + error.message };
  return openSpace(found);
}

/**
 * « Créer un compte » pour un parent, un élève ou un membre du personnel : l'établissement a déjà
 * ouvert la fiche et remis un identifiant et un mot de passe provisoire ; la personne choisit ici
 * son propre mot de passe. Rien n'est créé sans l'établissement : c'est ce qui garantit le cloisonnement.
 */
export async function activateAccount(_: ActionState, form: FormData): Promise<ActionState> {
  const identifier = str(form, "identifier")?.toLowerCase();
  const temp = (form.get("temp") as string) ?? "";
  const pwd = (form.get("password") as string) ?? "";
  const confirm = (form.get("confirm") as string) ?? "";
  const fields: Record<string, string> = {};
  if (!identifier) fields.identifier = "Saisissez l'identifiant remis par l'établissement.";
  if (!temp) fields.temp = "Saisissez le mot de passe provisoire remis par l'établissement.";
  if (pwd.length < 8 || !/[0-9]/.test(pwd) || !/[A-Za-z]/.test(pwd)) fields.password = "8 caractères minimum, avec au moins une lettre et un chiffre.";
  else if (pwd === temp) fields.password = "Choisissez un mot de passe différent du mot de passe provisoire.";
  if (pwd !== confirm) fields.confirm = "Ressaisissez le même mot de passe.";
  if (Object.keys(fields).length) return { error: "Veuillez corriger le formulaire.", fields };

  const wrong = "Identifiant ou mot de passe provisoire incorrect.";
  const found = await findAccount(identifier!, temp, wrong);
  if ("error" in found) return { error: found.error };
  const store = await cookies();
  store.delete(CONTEXT_COOKIE);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: found.email, password: temp });
  if (error) return { error: wrong };
  if (await isDemoUser()) return openSpace(found);
  const { error: e2 } = await supabase.auth.updateUser({ password: pwd });
  if (e2) return { error: "Impossible d'enregistrer le mot de passe : " + e2.message };
  return openSpace(found);
}

export async function logout() {
  const supabase = await createClient();
  // Cet appareil seulement : se déconnecter de l'ordinateur ne coupe pas la session du téléphone.
  await supabase.auth.signOut({ scope: "local" });
  const store = await cookies();
  // Même si le serveur d'authentification ne répond pas, la session est effacée ici.
  store.getAll().filter((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name)).forEach((c) => store.delete(c.name));
  store.delete(CONTEXT_COOKIE);
  redirect("/?deconnecte=1");
}

export async function forgotPassword(_: ActionState, form: FormData): Promise<ActionState> {
  const email = str(form, "email")?.toLowerCase();
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    return { error: "Adresse e-mail invalide.", fields: { email: "Exemple : prenom.nom@exemple.sn" } };
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/callback?next=/reinitialiser` });
  if (error) console.error("Mot de passe oublié, envoi refusé :", error.status, error.code); // sans l'adresse ; visible dans les journaux Vercel
  // Même message que l'adresse existe ou non (évite de révéler les comptes)
  return {
    ok: true,
    message:
      "Si un compte correspond à cette adresse, un e-mail de réinitialisation vient d'être envoyé. Les élèves sans e-mail doivent s'adresser au secrétariat.",
  };
}

export async function updatePassword(_: ActionState, form: FormData): Promise<ActionState> {
  const pwd = (form.get("password") as string) ?? "";
  const confirm = (form.get("confirm") as string) ?? "";
  if (pwd.length < 8 || !/[0-9]/.test(pwd) || !/[A-Za-z]/.test(pwd))
    return { error: "Mot de passe trop faible.", fields: { password: "8 caractères minimum, avec au moins une lettre et un chiffre." } };
  if (pwd !== confirm) return { error: "Les deux mots de passe ne correspondent pas.", fields: { confirm: "Ressaisissez le même mot de passe." } };
  if (await isDemoUser()) return { error: DEMO_BLOCKED };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: pwd });
  if (error) return { error: "Impossible de modifier le mot de passe : " + error.message };
  return { ok: true, message: "Mot de passe modifié." };
}

export async function switchContext(form: FormData) {
  const v = String(form.get("ctx") ?? "");
  const store = await cookies();
  if (v === "super") store.delete(CONTEXT_COOKIE);
  else store.set(CONTEXT_COOKIE, v, { httpOnly: true, sameSite: "lax", path: "/" });
  redirect(v === "super" ? "/super-admin" : await homeFor());
}
