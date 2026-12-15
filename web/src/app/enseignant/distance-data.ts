import "server-only";
import { requireRole } from "@/lib/auth";

/** Enseignant connecté + ses couples classe/matière (pour les formulaires). */
export async function teacherContext() {
  const ctx = await requireRole("teacher");
  const { data: me } = await ctx.supabase.from("teachers").select("id, first_name, last_name").eq("school_id", ctx.schoolId).eq("user_id", ctx.user.id).maybeSingle();
  const { data: cs } = me
    ? await ctx.supabase.from("class_subjects").select("class_id, subject_id, classes(name), subjects(name)").eq("teacher_id", me.id)
    : { data: [] };
  const options = ((cs ?? []) as unknown as { class_id: string; subject_id: string; classes: { name: string }; subjects: { name: string } }[])
    .map((c) => ({ value: `${c.class_id}|${c.subject_id}`, label: `${c.classes.name} · ${c.subjects.name}`, classId: c.class_id }))
    .sort((a, b) => a.label.localeCompare(b.label));
  return { ...ctx, me, options, classIds: [...new Set(options.map((o) => o.classId))] };
}
