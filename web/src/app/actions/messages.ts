"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole, type ActionState } from "@/lib/auth";
import { humanError, str } from "@/lib/format";
import { SPACE, type Space } from "@/lib/messages";

const space = (f: FormData) => {
  const k = str(f, "space") as Space | null;
  return k && k in SPACE ? SPACE[k] : null;
};

export async function startConversation(_: ActionState, f: FormData): Promise<ActionState> {
  const sp = space(f);
  if (!sp) return { error: "Espace inconnu." };
  const { supabase, schoolId } = await requireRole(sp.role);
  const fields: Record<string, string> = {};
  const subject = str(f, "subject"), body = str(f, "body"), student = str(f, "student_id"), to = str(f, "to");
  if (!to) fields.to = "Choisissez le destinataire.";
  if (!subject || subject.length < 2 || subject.length > 120) fields.subject = "Objet obligatoire (120 caractères maximum).";
  if (!body) fields.body = "Écrivez votre message.";
  else if (body.length > 4000) fields.body = "4 000 caractères maximum.";
  if (Object.keys(fields).length) return { error: "Certains champs sont à corriger.", fields };
  const { data, error } = await supabase.rpc("open_conversation", { p_school: schoolId, p_side: sp.side, p_to: to, p_subject: subject, p_body: body, p_student: student });
  if (error) return { error: humanError(error) };
  revalidatePath(sp.base);
  redirect(`${sp.base}/${data}`);
}

export async function sendMessage(_: ActionState, f: FormData): Promise<ActionState> {
  const sp = space(f);
  if (!sp) return { error: "Espace inconnu." };
  const { supabase } = await requireRole(sp.role);
  const id = str(f, "conversation_id"), body = str(f, "body");
  if (!body) return { error: "Écrivez votre message." };
  const { error } = await supabase.rpc("send_message", { p_conv: id, p_side: sp.side, p_body: body });
  if (error) return { error: humanError(error) };
  revalidatePath(`${sp.base}/${id}`);
  return { ok: true };
}

/** L'élève ou l'enseignant signale leur conversation : l'administration peut alors la lire. */
export async function reportConversation(_: ActionState, f: FormData): Promise<ActionState> {
  const sp = space(f);
  if (!sp) return { error: "Espace inconnu." };
  const { supabase } = await requireRole(sp.role);
  const id = str(f, "conversation_id");
  const { error } = await supabase.rpc("report_conversation", { p_conv: id, p_side: sp.side, p_reason: str(f, "reason") });
  if (error) return { error: humanError(error) };
  revalidatePath(`${sp.base}/${id}`);
  return { ok: true };
}

export async function closeReport(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("admin");
  const { error } = await supabase.rpc("close_conversation_report", { p_conv: str(f, "conversation_id") });
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/messages");
  redirect("/admin/messages");
}
