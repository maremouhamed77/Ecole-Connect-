"use server";
import { revalidatePath } from "next/cache";
import { requireRole, type ActionState } from "@/lib/auth";
import { FEES_STAFF } from "@/lib/staff";
import { todayDakar } from "@/lib/distance";
import { fmtXof, humanError, str } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/labels";
import { currentYear } from "@/lib/school";
import { isAdultSchool } from "@/lib/terms";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const fail = (fields: Record<string, string>): ActionState => ({ error: "Certains champs sont à corriger.", fields });
/** Accepte « 35 000 » comme « 35000 ». */
const amount = (f: FormData, k = "amount") => {
  const n = Number((str(f, k) ?? "").replace(/[\s\u202f\u00a0.]/g, ""));
  return Number.isInteger(n) && n > 0 && n <= 50_000_000 ? n : null;
};

export async function addFee(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await requireRole("admin", FEES_STAFF);
  const fields: Record<string, string> = {};
  const label = str(f, "label"), xof = amount(f), due = str(f, "due_on"), times = Number(str(f, "times") ?? 1);
  if (!label || label.length < 2 || label.length > 80) fields.label = "Nom du frais obligatoire (80 caractères maximum).";
  if (!xof) fields.amount = "Montant en FCFA obligatoire.";
  if (!due || !DATE_RE.test(due)) fields.due_on = "Date d'échéance obligatoire.";
  if (!(Number.isInteger(times) && times >= 1 && times <= 12)) fields.times = "Entre 1 et 12 mois.";
  if (Object.keys(fields).length) return fail(fields);
  const year = await currentYear(supabase, schoolId);
  if (!year) return { error: "Définissez d'abord l'année scolaire en cours dans les paramètres." };
  const [kind, id] = (str(f, "scope") ?? "").split(":");
  const [y, m, d] = due!.split("-").map(Number);
  const rows = Array.from({ length: times }, (_, i) => {
    // Le 31 devient le dernier jour des mois plus courts
    const lastDay = new Date(Date.UTC(y, m + i, 0)).getUTCDate();
    return {
      school_id: schoolId, academic_year_id: year.id, label: times > 1 ? `${label} ${i + 1} sur ${times}` : label, amount_xof: xof,
      due_on: new Date(Date.UTC(y, m - 1 + i, Math.min(d, lastDay))).toISOString().slice(0, 10),
      level_id: kind === "niveau" ? id : null, class_id: kind === "classe" ? id : null,
    };
  });
  const { error } = await supabase.from("fee_items").insert(rows);
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/finances", "layout");
  return { ok: true, message: times > 1 ? `${times} échéances ajoutées.` : "Frais ajouté." };
}

export async function deleteFee(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await requireRole("admin", FEES_STAFF);
  const { error } = await supabase.from("fee_items").delete().eq("id", str(f, "id") ?? "").eq("school_id", schoolId);
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/finances", "layout");
  return { ok: true, message: "Frais retiré." };
}

export async function addAdjustment(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await requireRole("admin", FEES_STAFF);
  const student = str(f, "student_id") ?? "", label = str(f, "adj_label"), xof = amount(f, "adj_amount");
  const fields: Record<string, string> = {};
  if (!label || label.length < 2 || label.length > 100) fields.adj_label = "Motif obligatoire.";
  if (!xof) fields.adj_amount = "Montant en FCFA obligatoire.";
  if (Object.keys(fields).length) return fail(fields);
  const year = await currentYear(supabase, schoolId);
  if (!year) return { error: "Aucune année scolaire en cours." };
  const { error } = await supabase.from("fee_adjustments").insert({
    school_id: schoolId, student_id: student, academic_year_id: year.id, label, amount_xof: str(f, "sens") === "supplement" ? xof : -xof!,
  });
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/finances", "layout");
  return { ok: true, message: "Enregistré." };
}
export async function deleteAdjustment(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId } = await requireRole("admin", FEES_STAFF);
  const { error } = await supabase.from("fee_adjustments").delete().eq("id", str(f, "id") ?? "").eq("school_id", schoolId);
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/finances", "layout");
  return { ok: true, message: "Retiré." };
}

export async function recordPayment(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("admin", FEES_STAFF);
  const fields: Record<string, string> = {};
  const xof = amount(f), method = str(f, "method") ?? "", paidOn = str(f, "paid_on");
  const reference = str(f, "reference"), note = str(f, "note");
  if (!xof) fields.amount = "Montant en FCFA obligatoire.";
  if (!PAYMENT_METHODS[method]) fields.method = "Choisissez le moyen de paiement.";
  if (!paidOn || !DATE_RE.test(paidOn)) fields.paid_on = "Date obligatoire.";
  else if (paidOn > todayDakar()) fields.paid_on = "La date ne peut pas être dans le futur.";
  if (reference && reference.length > 80) fields.reference = "80 caractères maximum.";
  if (note && note.length > 200) fields.note = "200 caractères maximum.";
  if (Object.keys(fields).length) return fail(fields);
  const { error } = await supabase.rpc("record_fee_payment", {
    p_student: str(f, "student_id"), p_amount: xof, p_method: method, p_paid_on: paidOn, p_reference: reference, p_note: note,
  });
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/finances", "layout");
  return { ok: true, message: `Paiement de ${fmtXof(xof)} enregistré. Le reçu est dans la liste des paiements.` };
}

export async function cancelPayment(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase } = await requireRole("admin", FEES_STAFF);
  const { error } = await supabase.rpc("cancel_fee_payment", { p_id: str(f, "id"), p_reason: str(f, "reason") });
  if (error) return { error: humanError(error) };
  revalidatePath("/admin/finances", "layout");
  return { ok: true, message: "Paiement annulé. Il reste visible dans l'historique." };
}

export async function remindLateFees(_: ActionState, f: FormData): Promise<ActionState> {
  const { supabase, schoolId, active } = await requireRole("admin", FEES_STAFF);
  const adult = isAdultSchool(active.school_type), students = [...new Set((str(f, "students") ?? "").split(",").filter(Boolean))], deadline = str(f, "deadline");
  if (!students.length) return { error: "Aucune famille à relancer." };
  if (deadline && (!DATE_RE.test(deadline) || deadline < todayDakar())) return { error: "Choisissez une date à venir.", fields: { deadline: "Date à venir." } };
  const many = students.length > 1, total = { sent: 0, no_account: 0, recent: 0, up_to_date: 0 };
  const s = (n: number) => (n > 1 ? "s" : "");
  for (let i = 0; i < students.length; i += 200) {
    const { data, error } = await supabase.rpc("remind_late_fees", { p_school: schoolId, p_students: students.slice(i, i + 200), p_deadline: deadline, p_min_days: many ? 7 : 1 });
    if (error) return { error: (total.sent ? `${total.sent} relance${s(total.sent)} envoyée${s(total.sent)}, puis arrêt. ` : "") + humanError(error) };
    for (const k of Object.keys(total) as (keyof typeof total)[]) total[k] += Number((data as typeof total)[k]);
  }
  revalidatePath("/admin", "layout");
  const { sent, no_account, recent, up_to_date } = total;
  const parts = [
    sent ? `Relance envoyée pour ${sent} ${adult ? "étudiant" : "élève"}${s(sent)}.` : "Aucune relance envoyée.",
    no_account ? `${no_account} sans compte ${adult ? "étudiant" : "parent/tuteur"} : utilisez WhatsApp ou le téléphone.` : "",
    recent ? (many ? `${recent} déjà relancé${s(recent)} depuis moins de 7 jours.` : "Déjà relancé aujourd'hui.") : "",
    up_to_date ? `${up_to_date} déjà à jour.` : "",
  ].filter(Boolean).join(" ");
  return sent ? { ok: true, message: parts } : { error: parts };
}
