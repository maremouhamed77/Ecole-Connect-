import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export async function currentYear(supabase: SupabaseClient, schoolId: string) {
  const { data } = await supabase.from("academic_years").select("*").eq("school_id", schoolId).eq("is_current", true).maybeSingle();
  return data as { id: string; label: string; starts_on: string } | null;
}

export async function classOptions(supabase: SupabaseClient, schoolId: string, yearId?: string) {
  let q = supabase.from("class_overview").select("id, name, sort_order, academic_year_id")
    .eq("school_id", schoolId).eq("archived", false);
  if (yearId) q = q.eq("academic_year_id", yearId);
  const { data } = await q.order("sort_order").order("name");
  return (data ?? []) as { id: string; name: string }[];
}

/** Classes de l'année en cours (pour les listes de choix). RLS appliquée. */
export async function currentClasses(supabase: SupabaseClient, schoolId: string) {
  const { data } = await supabase.from("classes").select("id, name, academic_years!inner(is_current)").eq("school_id", schoolId)
    .eq("academic_years.is_current", true).order("name");
  return ((data ?? []) as { id: string; name: string }[]).map((c) => ({ id: c.id, name: c.name }));
}
