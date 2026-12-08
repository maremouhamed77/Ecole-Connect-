import "server-only";
import { createClient } from "./supabase/server";

export type Plan = { id: string; code: string; name: string; monthly_price_xof: number | null; max_students: number | null; description: string | null; features: string[]; highlighted: boolean };

/** Formules publiques : lues dans la base, modifiables par le Super Administrateur. */
export async function publicPlans(): Promise<Plan[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("plans").select("id, code, name, monthly_price_xof, max_students, description, features, highlighted, sort_order")
    .eq("active", true).order("sort_order").order("monthly_price_xof", { nullsFirst: false });
  return (data ?? []) as Plan[];
}
