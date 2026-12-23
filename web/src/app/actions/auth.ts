"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CONTEXT_COOKIE, REMEMBER_COOKIE } from "@/lib/supabase/cookies";
import { DEMO_BLOCKED, homeFor, isDemoUser, type ActionState } from "@/lib/auth";
import { str } from "@/lib/format";

const GENERIC = "Identifiant ou mot de passe incorrect. Après 10 essais, la connexion par identifiant est bloquée pendant 10 minutes.";

export type Espace = "parent" | "eleve" | "etablissement";
export type ProfilEtab = "direction" | "administration" | "enseignant";

const ESPACE_ROLES: Record<string, string[]> = {
  parent: ["parent"], eleve: ["student"],
  etablissement: ["admin", "teacher"], direction: ["admin"], administration: ["admin"], enseignant: ["teacher"],
};
const ROLE_SPACE_LABEL: Record<string, string> = {
  parent: "l'Espace parent", student: "l'Espace élève",
  teacher: "l'Espace établissement, profil Enseignant", admin: "l'Espace établissement, profil Direction ou Administration",
};

/**
 * Résout un identifiant (e-mail ou nom d'utilisateur) en adresse e-mail. Pour un nom d'utilisateur,
 * la base ne renvoie l'adresse que si le mot de passe est juste (fonction login_email) : aucune clé
 * de service n'est nécessaire et les adresses ne fuient pas.
 */
async function resolveEmail(identifier: string, password: string): Promise<string | null> {
  if (identifier.includes("@")) return identifier;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("login_email", { p_username: identifier, p_password: password });
  if (error) return null;
  return (data as string | null) ?? null;
}

/**
 * Cloisonnement des espaces : un parent n'entre que par l'Espace parent, un élève par l'Espace élève,
 * le personnel par l'Espace établissement avec son profil. Sinon on déconnecte avec un message clair.
 */
async function enterSpace(supabase: Awaited<ReturnType<typeof createClient>>, espace: string | null, profil: string | null): Promise<string | null> {
  const key = espace === "etablissement" && profil ? profil : espace;
  if (!key || !ESPACE_ROLES[key]) return null;
  const allowed = ESPACE_ROLES[key];
  const { data: auth } = await supabase.auth.getUser();
  const { data: ms } = await supabase.rpc("my_schools");
  const list = (ms ?? []) as { school_id: string; role: string }[];
  const { data: prof } = await supabase.from("profiles").select("is_super_admin").eq("id", auth.user!.id).single();
  const pending = !!auth.user?.user_metadata?.pending_school;
  const match = list.filter((m) => allowed.includes(m.role));
  if (match.length === 0 && !(espace === "etablissement" && (prof?.is_super_admin || (pending && profil !== "enseignant")))) {
    await supabase.auth.signOut();
    const own = [...new Set(list.map((m) => ROLE_SPACE_LABEL[m.role]).filter(Boolean))];
    return own.length
      ? `Ce compte n'a pas accès à cet espace. Connectez-vous plutôt depuis ${own.join(" ou ")}.`
      : "Ce compte n'a pas accès à cet espace. Vérifiez auprès du secrétariat de votre établissement.";
  }
  const store = await cookies();
  if (match.length === 1) store.set(CONTEXT_COOKIE, `${match[0].school_id}:${match[0].role}`, { httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production" });
  return null;
}

export async function login(_: ActionState, form: FormData): Promise<ActionState> {
  const identifier = str(form, "identifier")?.toLowerCase();
  const password = (form.get("password") as string) ?? "";
  const remember = form.get("remember") === "on";
  const espace = str(form, "espace");
  const profil = str(form, "profil");
  const fields: Record<string, string> = {};
  if (!identifier) fields.identifier = "Saisissez votre adresse e-mail ou votre identifiant.";
  if (!password) fields.password = "Saisissez votre mot de passe.";
  if (Object.keys(fields).length) return { error: "Veuillez compléter le formulaire.", fields };

  // Connexion par identifiant (ex. matricule d'élève) : on retrouve l'e-mail côté serveur.
  const email = await resolveEmail(identifier!, password);
  if (!email) return { error: GENERIC };

  const store = await cookies();
  store.set(REMEMBER_COOKIE, remember ? "1" : "0", {
    httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production",
    ...(remember ? { maxAge: 60 * 60 * 24 * 30 } : {}),
  });
  store.delete(CONTEXT_COOKIE);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: error.message.includes("Invalid") ? GENERIC : "Connexion impossible : " + error.message };
  const denied = await enterSpace(supabase, espace, profil);
  if (denied) return { error: denied };
  redirect("/espace");
}

/**
 * « Créer mon compte » pour un parent, un élève ou un membre du personnel : l'établissement a déjà
 * ouvert la fiche et remis un identifiant et un mot de passe provisoire ; la personne choisit ici
 * son propre mot de passe. Rien n'est créé sans l'établissement : c'est ce qui garantit le cloisonnement.
 */
export async function activateAccount(_: ActionState, form: FormData): Promise<ActionState> {
  const identifier = str(form, "identifier")?.toLowerCase();
  const temp = (form.get("temp") as string) ?? "";
  const pwd = (form.get("password") as string) ?? "";
  const confirm = (form.get("confirm") as string) ?? "";
  const espace = str(form, "espace");
  const profil = str(form, "profil");
  const fields: Record<string, string> = {};
  if (!identifier) fields.identifier = "Saisissez l'identifiant remis par l'établissement.";
  if (!temp) fields.temp = "Saisissez le mot de passe provisoire remis par l'établissement.";
  if (pwd.length < 8 || !/[0-9]/.test(pwd) || !/[A-Za-z]/.test(pwd)) fields.password = "8 caractères minimum, avec au moins une lettre et un chiffre.";
  else if (pwd === temp) fields.password = "Choisissez un mot de passe différent du mot de passe provisoire.";
  if (pwd !== confirm) fields.confirm = "Ressaisissez le même mot de passe.";
  if (Object.keys(fields).length) return { error: "Veuillez corriger le formulaire.", fields };

  const email = await resolveEmail(identifier!, temp);
  if (!email) return { error: "Identifiant ou mot de passe provisoire incorrect." };
  const store = await cookies();
  store.delete(CONTEXT_COOKIE);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: temp });
  if (error) return { error: "Identifiant ou mot de passe provisoire incorrect." };
  const denied = await enterSpace(supabase, espace, profil);
  if (denied) return { error: denied };
  if (await isDemoUser()) redirect("/espace");
  const { error: e2 } = await supabase.auth.updateUser({ password: pwd });
  if (e2) return { error: "Impossible d'enregistrer le mot de passe : " + e2.message };
  redirect("/espace");
}

export async function logout() {
  const supabase = await createClient();
  // Cet appareil seulement : se déconnecter de l'ordinateur ne coupe pas la session du téléphone.
  await supabase.auth.signOut({ scope: "local" });
  const store = await cookies();
  // Même si le serveur d'authentification ne répond pas, la session est effacée ici.
  store.getAll().filter((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name)).forEach((c) => store.delete(c.name));
  store.delete(CONTEXT_COOKIE);
  redirect("/connexion?deconnecte=1");
}

export async function forgotPassword(_: ActionState, form: FormData): Promise<ActionState> {
  const email = str(form, "email")?.toLowerCase();
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    return { error: "Adresse e-mail invalide.", fields: { email: "Exemple : prenom.nom@exemple.sn" } };
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/callback?next=/reinitialiser` });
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
