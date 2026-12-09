import { SESSION_SELECT, SectionTitle, SessionCard } from "@/components/distance";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { sessionState, type SessionRow, daysAgoIso } from "@/lib/distance";
import { familyKids } from "@/lib/family";

export const metadata = { title: "Cours en ligne" };

export default async function ParentOnline() {
  const { supabase, schoolId } = await requireRole("parent");
  const kids = (await familyKids(supabase, schoolId)).filter((k) => k.classId);
  if (!kids.length) return <Empty>Aucun enfant inscrit dans une classe cette année.</Empty>;
  const since = daysAgoIso(14);
  const { data } = await supabase.from("online_sessions").select(SESSION_SELECT).in("class_id", kids.map((k) => k.classId!)).gte("starts_at", since).order("starts_at");
  const rows = (data ?? []) as unknown as SessionRow[];
  const { data: joins } = await supabase.from("session_joins").select("session_id, student_id").in("student_id", kids.map((k) => k.id));
  const joined = new Set((joins ?? []).map((j) => `${j.session_id}:${j.student_id}`));
  return (
    <>
      <PageHeader title="Cours en ligne" subtitle="Les cours en direct de vos enfants et leur présence." />
      {kids.map((k) => {
        const mine = rows.filter((s) => s.class_id === k.classId);
        const next = mine.filter((s) => ["a_venir", "ouvert", "en_cours"].includes(sessionState(s)));
        const past = mine.filter((s) => sessionState(s) === "termine").reverse();
        const present = past.filter((s) => joined.has(`${s.id}:${k.id}`)).length;
        return (
          <section key={k.id} className="mb-8">
            <SectionTitle>{k.first_name} {k.last_name.toUpperCase()} · {k.className}</SectionTitle>
            {past.length > 0 && <p className="mb-3 text-sm text-slate-600">Présence en ligne sur 14 jours : <strong>{present} / {past.length}</strong> cours.</p>}
            {!next.length && !past.length ? <Empty>Aucun cours en ligne programmé.</Empty> : (
              <ul className="space-y-3">
                {next.map((s) => <SessionCard key={s.id} s={s} />)}
                {past.map((s) => <SessionCard key={s.id} s={s} action={
                  <Badge tone={joined.has(`${s.id}:${k.id}`) ? "green" : "red"}>{joined.has(`${s.id}:${k.id}`) ? "Présent(e)" : "Absent(e)"}</Badge>} />)}
              </ul>
            )}
          </section>
        );
      })}
    </>
  );
}
