import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type ClassStudent = { id: string; first_name: string; last_name: string; matricule: string | null };

/** Élèves inscrits (actifs) d'une classe, triés par nom. RLS appliquée. */
export async function classStudents(supabase: SupabaseClient, classId: string): Promise<ClassStudent[]> {
  const { data } = await supabase.from("enrollments").select("students(id, first_name, last_name, matricule, status)").eq("class_id", classId).eq("status", "actif");
  return ((data ?? []).map((e) => e.students) as unknown as (ClassStudent & { status: string })[])
    .filter((s) => s && s.status === "actif")
    .sort((a, b) => a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name));
}
