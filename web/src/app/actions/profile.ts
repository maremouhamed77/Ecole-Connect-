"use server";
import { revalidatePath } from "next/cache";
import { getSession, type ActionState } from "@/lib/auth";
import { humanError, str } from "@/lib/format";

export async function updateProfile(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await getSession();
  if (!s) return { error: "Session expirée, reconnectez-vous." };
  const name = str(f, "full_name");
  const phone = str(f, "phone");
  if (!name) return { error: "Certains champs sont à corriger.", fields: { full_name: "Nom obligatoire." } };
  if (phone && !/^\+?[0-9 ]{7,20}$/.test(phone)) return { error: "Certains champs sont à corriger.", fields: { phone: "Numéro invalide." } };
  const { error } = await s.supabase.from("profiles").update({ full_name: name, phone, ...(f.has("civility") ? { civility: ["M", "Mme"].includes(str(f, "civility") ?? "") ? str(f, "civility") : null } : {}) }).eq("id", s.user.id);
  if (error) return { error: humanError(error) };
  revalidatePath("/", "layout");
  return { ok: true, message: "Profil enregistré." };
}
