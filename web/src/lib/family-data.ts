import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireRole } from "./auth";
import { familyKids, type Kid } from "./family";
import { EVAL_SELECT, SLOT_SELECT, type Evaluation, type Grade, type Slot, type Stats } from "./scolarite";

export type FamilyRole = "parent" | "student";
export const BASE: Record<FamilyRole, string> = { parent: "/parent", student: "/eleve" };

/** Contexte d'une page famille : enfants visibles et enfant affiché (?enfant=…). */
export async function familyContext(role: FamilyRole, enfant?: string | string[]) {
  const ctx = await requireRole(role);
  const kids = await familyKids(ctx.supabase, ctx.schoolId, role === "student" ? { userId: ctx.user.id } : undefined);
  const wanted = Array.isArray(enfant) ? enfant[0] : enfant;
  const kid: Kid | null = kids.find((k) => k.id === wanted) ?? kids[0] ?? null;
  const { data: school } = await ctx.supabase.from("schools").select("period_type").eq("id", ctx.schoolId).maybeSingle();
  return { ...ctx, kids, kid, base: BASE[role], periodType: (school?.period_type as string | null) ?? "semestre" };
}

export async function loadTimetable(supabase: SupabaseClient, classId: string) {
  const { data } = await supabase.from("timetable_slots").select(SLOT_SELECT).eq("class_id", classId).order("weekday").order("starts");
  return (data ?? []) as unknown as Slot[];
}

/** Évaluations publiées de la classe, notes de l'élève, statistiques de classe et coefficients des matières. */
export async function loadGrades(supabase: SupabaseClient, kid: Kid, period?: number) {
  if (!kid.classId) return { evals: [], grades: [], stats: [], coefs: new Map<string, number>() };
  let q = supabase.from("evaluations").select(EVAL_SELECT).eq("class_id", kid.classId).eq("published", true).order("eval_date", { ascending: false });
  if (period) q = q.eq("period", period);
  const { data: ev } = await q;
  const evals = (ev ?? []) as unknown as Evaluation[];
  const ids = evals.map((e) => e.id);
  const [{ data: gr }, { data: st }, { data: cs }] = await Promise.all([
    ids.length ? supabase.from("grades").select("evaluation_id, student_id, value, status, comment").eq("student_id", kid.id).in("evaluation_id", ids) : Promise.resolve({ data: [] }),
    ids.length ? supabase.rpc("evaluation_stats", { p_ids: ids }) : Promise.resolve({ data: [] }),
    supabase.from("class_subjects").select("subject_id, coefficient").eq("class_id", kid.classId),
  ]);
  return {
    evals, grades: (gr ?? []) as Grade[], stats: (st ?? []) as Stats[],
    coefs: new Map(((cs ?? []) as { subject_id: string; coefficient: number }[]).map((c) => [c.subject_id, Number(c.coefficient)])),
  };
}

export type AttendanceRow = {
  id: string; kind: string; day: string; starts: string | null; ends: string | null; minutes: number | null;
  justified: boolean; reason: string | null; family_reason: string | null; family_reason_at: string | null;
};
export async function loadAttendance(supabase: SupabaseClient, studentId: string) {
  const { data } = await supabase.from("attendance")
    .select("id, kind, day, starts, ends, minutes, justified, reason, family_reason, family_reason_at")
    .eq("student_id", studentId).order("day", { ascending: false }).limit(200);
  return (data ?? []) as AttendanceRow[];
}

export type Announcement = { id: string; title: string; body: string; published_at: string; classes: { name: string } | null };
export type SchoolEvent = { id: string; title: string; description: string | null; starts_at: string; ends_at: string | null; location: string | null; classes: { name: string } | null };

export async function loadInfos(supabase: SupabaseClient, schoolId: string, limit = 30) {
  const { data } = await supabase.from("announcements").select("id, title, body, published_at, classes(name)")
    .eq("school_id", schoolId).order("published_at", { ascending: false }).limit(limit);
  return (data ?? []) as unknown as Announcement[];
}
export async function loadEvents(supabase: SupabaseClient, schoolId: string, fromIso: string, limit = 30) {
  const { data } = await supabase.from("school_events").select("id, title, description, starts_at, ends_at, location, classes(name)")
    .eq("school_id", schoolId).gte("starts_at", fromIso).order("starts_at").limit(limit);
  return (data ?? []) as unknown as SchoolEvent[];
}
