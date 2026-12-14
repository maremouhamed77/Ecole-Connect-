"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { CONTEXT_COOKIE, REMEMBER_COOKIE } from "@/lib/supabase/cookies";
import { DEMO_BLOCKED, homeFor, isDemoUser, type ActionState } from "@/lib/auth";
import { str } from "@/lib/format";

const GENERIC = "Identifiant ou mot de passe incorrect.";

export async function login(_: ActionState, form: FormData): Promise<ActionState> {
  const identifier = str(form, "identifier")?.toLowerCase();
  const password = (form.get("password") as string) ?? "";
  const remember = form.get("remember") === "on";
  const fields: Record<string, string> = {};
  if (!identifier) fields.identifier = "Saisissez votre adresse e-mail ou votre identifiant.";
  if (!password) fields.password = "Saisissez votre mot de passe.";
  if (Object.keys(fields).length) return { error: "Veuillez compléter le formulaire.", fields };

  // Connexion par identifiant (ex. matricule d'élève) : on retrouve l'e-mail côté serveur.
  let email = identifier!;
  if (!email.includes("@")) {
    const svc = createServiceClient();
    const { data: p } = await svc.from("profiles").select("id").eq("username", email).maybeSingle();
    if (!p) return { error: GENERIC };
    const { data: u } = await svc.auth.admin.getUserById(p.id);
    if (!u.user?.email) return { error: GENERIC };
    email = u.user.email;
  }

  const store = await cookies();
  store.set(REMEMBER_COOKIE, remember ? "1" : "0", {
    httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production",
    ...(remember ? { maxAge: 60 * 60 * 24 * 30 } : {}),
  });
  store.delete(CONTEXT_COOKIE);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: error.message.includes("Invalid") ? GENERIC : "Connexion impossible : " + error.message };
  redirect("/espace");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const store = await cookies();
  store.delete(CONTEXT_COOKIE);
  redirect("/connexion");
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
