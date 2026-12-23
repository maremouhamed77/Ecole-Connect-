import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export async function currentYear(supabase: SupabaseClient, schoolId: string) {
  const { data } = await supabase.from("academic_years").select("*").eq("school_id", schoolId).eq("is_current", true).maybeSingle();
  return data as { id: string; label: string } | null;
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

/** Élèves actifs visibles, pour les listes de choix : toutes les pages (1 000 lignes au plus par appel), homonymes distingués par matricule. */
export async function studentOptions(supabase: SupabaseClient, schoolId: string) {
  const all: { id: string; first_name: string; last_name: string; matricule: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase.from("students").select("id, first_name, last_name, matricule").eq("school_id", schoolId).eq("status", "actif")
      .order("last_name").order("first_name").order("id").range(from, from + 999);
    all.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  const name = (s: (typeof all)[number]) => `${s.last_name.toUpperCase()} ${s.first_name}`;
  const seen = new Map<string, number>();
  for (const s of all) seen.set(name(s), (seen.get(name(s)) ?? 0) + 1);
  return all.map((s) => ({ ...s, label: seen.get(name(s))! > 1 ? `${name(s)} (${s.matricule})` : name(s) }));
}
