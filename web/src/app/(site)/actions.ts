"use server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import type { ActionState } from "@/lib/auth";
import { str } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { CONTEXT_COOKIE, REMEMBER_COOKIE } from "@/lib/supabase/cookies";

/** Demande envoyée depuis le site : enregistrée dans la base, visible par le Super Administrateur. */
export async function submitLead(_: ActionState, f: FormData): Promise<ActionState> {
  if (str(f, "website")) return { ok: true, message: "Merci, votre demande a bien été envoyée." }; // piège à robots
  const fields: Record<string, string> = {};
  const kind = str(f, "kind") ?? "demo";
  if (!str(f, "school_name")) fields.school_name = "Indiquez le nom de l'établissement.";
  if (!str(f, "contact_name")) fields.contact_name = "Indiquez votre nom.";
  const phone = str(f, "phone");
  if (!phone || !/^\+?[0-9 ]{7,20}$/.test(phone)) fields.phone = "Numéro invalide (ex. +221 77 123 45 67).";
  const email = str(f, "email");
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fields.email = "Adresse e-mail invalide.";
  const count = str(f, "student_count");
  if (count && !(Number(count) > 0 && Number(count) < 100000)) fields.student_count = "Nombre invalide.";
  if (f.get("consent") !== "on") fields.consent = "Votre accord est nécessaire pour traiter la demande.";
  if (Object.keys(fields).length) return { error: "Certains champs sont à corriger.", fields };
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_lead", {
    p_kind: kind, p_school_name: str(f, "school_name"), p_contact_name: str(f, "contact_name"), p_contact_role: str(f, "contact_role"),
    p_phone: phone, p_email: email, p_student_count: count ? Number(count) : null, p_school_type: str(f, "school_type"),
    p_city: str(f, "city"), p_plan_code: str(f, "plan_code"), p_message: str(f, "message"),
  });
  if (error) return { error: error.message.replace(/^.*?: /, "") };
  return {
    ok: true,
    message: kind === "demo"
      ? "Merci ! Votre demande de démonstration est enregistrée. L'équipe ÉcoleConnect vous recontacte pour fixer un rendez-vous."
      : "Merci ! Votre demande est enregistrée. L'équipe ÉcoleConnect vous recontacte rapidement.",
  };
}

const DEMO: Record<string, string> = {
  admin: "proviseur@demo.ecoleconnect.test",
  surveillant: "surveillant@demo.ecoleconnect.test",
  comptable: "comptable@demo.ecoleconnect.test",
  teacher: "prof.maths@demo.ecoleconnect.test",
  parent: "parent.diop@demo.ecoleconnect.test",
  student: "eleve.awa@demo.ecoleconnect.test",
};

/**
 * Mot de passe PUBLIC des comptes de la démonstration (lycée fictif « DEMO-LYC », remis à zéro chaque nuit
 * par la fonction reset_demo_school). Il n'ouvre que des données fictives et peut être désactivé avec DEMO_LOGIN_ENABLED=false.
 */
const DEMO_PUBLIC_PASSWORD = "Demo2026!";

/** Connexion en un clic aux espaces de démonstration. */
export async function demoLogin(f: FormData) {
  if (process.env.DEMO_LOGIN_ENABLED === "false") redirect("/demo?indisponible=1");
  const email = DEMO[String(f.getAll("role").at(-1))];
  if (!email) redirect("/demo");
  const store = await cookies();
  store.set(REMEMBER_COOKIE, "0", { httpOnly: true, sameSite: "lax", path: "/" });
  store.delete(CONTEXT_COOKIE);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: process.env.DEMO_PASSWORD || DEMO_PUBLIC_PASSWORD });
  if (error) redirect("/demo?indisponible=1");
  redirect("/espace");
}
