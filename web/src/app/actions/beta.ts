"use server";
import { revalidatePath } from "next/cache";
import { getSession, requireSuperAdmin, type ActionState } from "@/lib/auth";
import { humanError, str } from "@/lib/format";

/** Avis d'un testeur, depuis n'importe quel espace d'une école d'essai. La base vérifie qu'il en est membre. */
export async function sendFeedback(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await getSession();
  if (!s) return { error: "Votre session a expiré. Reconnectez-vous." };
  const message = str(f, "fb_message") ?? "", kind = str(f, "fb_kind") ?? "";
  const fields: Record<string, string> = {};
  if (!["probleme", "idee", "bien"].includes(kind)) fields.fb_kind = "Choisissez un type d'avis.";
  if (message.length < 5) fields.fb_message = "Écrivez quelques mots.";
  if (message.length > 2000) fields.fb_message = "2 000 caractères au plus.";
  if (Object.keys(fields).length) return { error: "Certains champs sont à corriger.", fields };
  const { error } = await s.supabase.rpc("send_beta_feedback", { p_school: str(f, "school"), p_kind: kind, p_message: message, p_page: str(f, "page") });
  if (error) return { error: humanError(error) };
  return { ok: true, message: "Merci ! Votre avis est transmis à ÉcoleConnect." };
}

export async function handleFeedback(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireSuperAdmin();
  const { error } = await supabase.from("beta_feedback").update({ handled_at: str(f, "undo") ? null : new Date().toISOString() }).eq("id", str(f, "id")!);
  if (error) return { error: humanError(error) };
  revalidatePath("/super-admin/beta");
  return { ok: true };
}

/** Remplit une école d'essai restée vide (création interrompue). */
export async function fillBeta(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireSuperAdmin();
  const { data, error } = await supabase.rpc("fill_beta_school", { p_school: str(f, "id") });
  if (error) return { error: humanError(error) };
  revalidatePath("/super-admin", "layout");
  return { ok: true, message: `${data} élèves fictifs ajoutés.` };
}
