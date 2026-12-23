"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CONTEXT_COOKIE } from "@/lib/supabase/cookies";

/** Après confirmation de l'e-mail : crée l'établissement en essai et ouvre son espace d'administration. */
export async function createMySchool() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_trial_school");
  if (error || !data) redirect("/bienvenue?erreur=1");
  (await cookies()).set(CONTEXT_COOKIE, `${data}:admin`, { httpOnly: true, sameSite: "lax", path: "/" });
  redirect("/admin");
}
