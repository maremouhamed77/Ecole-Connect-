import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Channel, Contact } from "./dossiers";

export type Balance = { student_id: string; class_id: string; class_name: string; total: number; due_now: number; paid: number };
export type FeeItem = { id: string; label: string; amount_xof: number; due_on: string; class_id: string | null; level_id: string | null };
export type Payment = {
  id: string; student_id: string; receipt_no: string; amount_xof: number; method: string; reference: string | null; paid_on: string; note: string | null;
  recorded_name: string | null; cancelled_at: string | null; cancel_reason: string | null;
};
export const PAYMENT_SELECT = "id, student_id, receipt_no, amount_xof, method, reference, paid_on, note, recorded_name, cancelled_at, cancel_reason";
/** Montant dû à ce jour et non payé (jamais négatif). */
export const late = (b: Pick<Balance, "due_now" | "paid">) => Math.max(0, Number(b.due_now) - Number(b.paid));

/** Soldes de tous les élèves visibles : l'API renvoie 1 000 lignes au plus par appel. */
export async function loadBalances(supabase: SupabaseClient, schoolId: string): Promise<Balance[]> {
  const out: Balance[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.rpc("student_balances", { p_school: schoolId }).order("student_id").range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as Balance[]).map((b) => ({ ...b, total: Number(b.total), due_now: Number(b.due_now), paid: Number(b.paid) })));
    if ((data ?? []).length < 1000) return out;
  }
}

/** Échéancier : les paiements et remises couvrent les échéances les plus anciennes d'abord. */
export function schedule(items: FeeItem[], paid: number, adjustments: number) {
  let left = paid - Math.min(0, adjustments);
  const extra = Math.max(0, adjustments);
  left -= extra;
  return [...items].sort((a, b) => a.due_on.localeCompare(b.due_on) || a.label.localeCompare(b.label)).map((i) => {
    const covered = Math.max(0, Math.min(i.amount_xof, left));
    left -= covered;
    return { ...i, covered };
  });
}

/** Tout ce qui concerne les frais d'un élève pour l'année en cours. */
export async function loadStudentFees(supabase: SupabaseClient, schoolId: string, studentId: string) {
  const [{ data: bal }, { data: year }] = await Promise.all([
    supabase.rpc("student_balances", { p_school: schoolId }).eq("student_id", studentId).maybeSingle(),
    supabase.from("academic_years").select("id, label").eq("school_id", schoolId).eq("is_current", true).maybeSingle(),
  ]);
  const b = bal as Balance | null;
  const [{ data: cls }, { data: items }, { data: adj }, { data: pay }] = await Promise.all([
    b ? supabase.from("classes").select("level_id").eq("id", b.class_id).maybeSingle() : Promise.resolve({ data: null }),
    year ? supabase.from("fee_items").select("id, label, amount_xof, due_on, class_id, level_id").eq("school_id", schoolId).eq("academic_year_id", year.id) : Promise.resolve({ data: [] }),
    year ? supabase.from("fee_adjustments").select("id, label, amount_xof").eq("student_id", studentId).eq("academic_year_id", year.id).order("created_at") : Promise.resolve({ data: [] }),
    supabase.from("fee_payments").select(PAYMENT_SELECT).eq("student_id", studentId).order("paid_on", { ascending: false }).order("receipt_no", { ascending: false }),
  ]);
  const mine = b ? ((items ?? []) as FeeItem[]).filter((i) => (!i.class_id || i.class_id === b.class_id) && (!i.level_id || i.level_id === cls?.level_id)) : [];
  const adjustments = (adj ?? []) as { id: string; label: string; amount_xof: number }[];
  const balance = b ? { ...b, total: Number(b.total), due_now: Number(b.due_now), paid: Number(b.paid) } : null;
  return {
    year, balance, adjustments, payments: (pay ?? []) as Payment[],
    schedule: schedule(mine, balance?.paid ?? 0, adjustments.reduce((t, a) => t + a.amount_xof, 0)),
  };
}

/** Élève en retard de paiement, avec le détail et les personnes à prévenir (late_fee_overview). */
export type LateFee = {
  student_id: string; first_name: string; last_name: string; matricule: string; class_id: string; class_name: string;
  late: number; since: string | null; lines: { label: string; due_on: string | null; left: number }[]; contacts: Contact[];
  reminders: number; last_reminder: string | null; last_channel: Channel | null;
};
export async function loadLateFees(supabase: SupabaseClient, schoolId: string): Promise<LateFee[]> {
  const out: LateFee[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.rpc("late_fee_overview", { p_school: schoolId }).range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as LateFee[]));
    if ((data ?? []).length < 1000) return out;
  }
}
