import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Kid = { id: string; first_name: string; last_name: string; matricule: string | null; classId: string | null; className: string | null };

/** « Awa DIOP · N° 2026-0145 » : le numéro accompagne toujours le nom. */
export const kidName = (k: Pick<Kid, "first_name" | "last_name" | "matricule">) =>
  `${k.first_name} ${k.last_name.toUpperCase()}${k.matricule ? ` · N° ${k.matricule}` : ""}`;

/** Enfants visibles (élève lui-même ou enfants du parent) avec leur classe de l'année en cours. RLS appliquée. */
export async function familyKids(supabase: SupabaseClient, schoolId: string, filter?: { userId: string }): Promise<Kid[]> {
  let q = supabase.from("students").select("id, first_name, last_name, matricule").eq("school_id", schoolId).eq("status", "actif").order("first_name");
  if (filter) q = q.eq("user_id", filter.userId);
  const { data: kids } = await q;
  if (!kids?.length) return [];
  const { data: enr } = await supabase.from("enrollments").select("student_id, class_id, classes(name), academic_years(is_current)")
    .in("student_id", kids.map((k) => k.id)).eq("status", "actif");
  const cur = new Map(((enr ?? []) as unknown as { student_id: string; class_id: string; classes: { name: string }; academic_years: { is_current: boolean } }[])
    .filter((e) => e.academic_years?.is_current).map((e) => [e.student_id, e]));
  return kids.map((k) => ({ ...k, classId: cur.get(k.id)?.class_id ?? null, className: cur.get(k.id)?.classes.name ?? null }));
}
