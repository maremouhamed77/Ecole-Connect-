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
  const { supabase } = await requireRole(sp.role);
  const fields: Record<string, string> = {};
  const subject = str(f, "subject"), body = str(f, "body"), student = str(f, "student_id"), to = str(f, "to");
  if (!student) fields.student_id = "Choisissez l'élève concerné.";
  if (!to) fields.to = "Choisissez le destinataire.";
  if (!subject || subject.length < 2 || subject.length > 120) fields.subject = "Objet obligatoire (120 caractères maximum).";
  if (!body) fields.body = "Écrivez votre message.";
  else if (body.length > 4000) fields.body = "4 000 caractères maximum.";
  if (Object.keys(fields).length) return { error: "Certains champs sont à corriger.", fields };
  const family = sp.side === "famille";
  const { data, error } = await supabase.rpc("start_conversation", {
    p_side: sp.side, p_student: student, p_subject: subject, p_body: body,
    p_teacher: family && to !== "administration" ? to : null, p_family: family ? null : to,
  });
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
