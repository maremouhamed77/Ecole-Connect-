import { SectionTitle, WORK_SELECT, WorkCard } from "@/components/distance";
import { Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { workStatus, type WorkRow } from "@/lib/distance";
import { familyKids } from "@/lib/family";

export const metadata = { title: "Travail à distance" };

export default async function ParentRemoteWork() {
  const { supabase, schoolId } = await requireRole("parent");
  const kids = (await familyKids(supabase, schoolId)).filter((k) => k.classId);
  if (!kids.length) return <Empty>Aucun enfant inscrit dans une classe cette année.</Empty>;
  const { data } = await supabase.from("assignments").select(WORK_SELECT).eq("kind", "devoir").in("class_id", kids.map((k) => k.classId!))
    .order("due_at", { ascending: false }).limit(100);
  const rows = (data ?? []) as unknown as WorkRow[];
  const { data: subs } = await supabase.from("submissions").select("assignment_id, student_id, feedback").in("student_id", kids.map((k) => k.id));
  const sub = new Map((subs ?? []).map((s) => [`${s.assignment_id}:${s.student_id}`, s]));
  return (
    <>
      <PageHeader title="Travail à distance" subtitle="Les devoirs de vos enfants : à rendre, rendus, corrigés." />
      {kids.map((k) => {
        const mine = rows.filter((w) => w.class_id === k.classId);
        const late = mine.filter((w) => workStatus(w.due_at, sub.get(`${w.id}:${k.id}`)) === "en_retard").length;
        return (
          <section key={k.id} className="mb-8">
            <SectionTitle>{k.first_name} {k.last_name.toUpperCase()} · {k.className}</SectionTitle>
            {late > 0 && <p className="mb-3 rounded-xl bg-red-50 px-4 py-2 text-sm text-red-800 ring-1 ring-red-200">{late} devoir(s) non rendu(s) après la date limite.</p>}
            {!mine.length ? <Empty>Aucun devoir pour le moment.</Empty> : (
              <ul className="space-y-3">
                {mine.map((w) => {
                  const s = sub.get(`${w.id}:${k.id}`);
                  return <WorkCard key={w.id} w={w} status={workStatus(w.due_at, s)}
                    extra={s?.feedback ? <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">Appréciation : {s.feedback}</p> : undefined} />;
                })}
              </ul>
            )}
          </section>
        );
      })}
    </>
  );
}
