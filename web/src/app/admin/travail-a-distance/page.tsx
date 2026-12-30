import { allRows } from "@/lib/all-rows";
import { SectionTitle, WORK_SELECT, WorkCard } from "@/components/distance";
import { Badge, Empty, PageHeader, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import type { WorkRow } from "@/lib/distance";

export const metadata = { title: "Travail à distance" };

export default async function AdminRemoteWork() {
  const { supabase, schoolId } = await requireRole("admin");
  const { data } = await supabase.from("assignments").select(WORK_SELECT).eq("school_id", schoolId).order("created_at", { ascending: false }).limit(100);
  const rows = (data ?? []) as unknown as WorkRow[];
  const ids = rows.map((r) => r.id);
  const [subs, { data: sizes }] = await Promise.all([
    allRows<{ assignment_id: string; feedback: string | null }>((a, b) => supabase.from("submissions").select("assignment_id, feedback").in("assignment_id", ids).order("id").range(a, b)),
    supabase.from("class_overview").select("id, student_count").eq("school_id", schoolId),
  ]);
  const size = new Map((sizes ?? []).map((c) => [c.id, Number(c.student_count)]));
  const c = new Map<string, { n: number; done: number }>();
  for (const s of subs) { const x = c.get(s.assignment_id) ?? { n: 0, done: 0 }; x.n++; if (s.feedback) x.done++; c.set(s.assignment_id, x); }
  const devoirs = rows.filter((r) => r.kind === "devoir");
  return (
    <>
      <PageHeader title="Travail à distance" subtitle="Devoirs et ressources publiés par les enseignants." />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Devoirs publiés" value={devoirs.length} />
        <Stat label="Ressources" value={rows.length - devoirs.length} />
        <Stat label="Travaux rendus" value={subs?.length ?? 0} tone="sky" />
        <Stat label="Travaux corrigés" value={(subs ?? []).filter((s) => s.feedback).length} />
      </div>
      <SectionTitle count={rows.length}>Publications récentes</SectionTitle>
      {!rows.length ? <Empty>Aucune publication pour le moment.</Empty> : (
        <ul className="space-y-3">
          {rows.map((w) => (
            <WorkCard key={w.id} w={w} action={w.kind === "devoir"
              ? <Badge tone="sky">{c.get(w.id)?.n ?? 0} / {size.get(w.class_id) ?? 0} rendus · {c.get(w.id)?.done ?? 0} corrigés</Badge> : undefined} />
          ))}
        </ul>
      )}
    </>
  );
}
