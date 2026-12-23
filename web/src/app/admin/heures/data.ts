import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Statement, Vacataire } from "@/lib/heures";

export async function loadVacataires(supabase: SupabaseClient, schoolId: string, month: string): Promise<Vacataire[]> {
  const { data, error } = await supabase.rpc("vacataire_hours", { p_school: schoolId, p_month: month + "-01" });
  if (error) throw new Error(error.message);
  return (data ?? []) as Vacataire[];
}
export async function loadStatement(supabase: SupabaseClient, teacherId: string, month: string): Promise<Statement> {
  const { data, error } = await supabase.rpc("teacher_statement", { p_teacher: teacherId, p_month: month + "-01" });
  if (error) throw new Error(error.message);
  return data as Statement;
}
