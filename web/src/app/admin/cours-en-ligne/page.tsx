import { allRows } from "@/lib/all-rows";
import { cancelSession } from "@/app/actions/distance";
import { SESSION_SELECT, SectionTitle, SessionCard } from "@/components/distance";
import { ConfirmAction } from "@/components/form";
import { Badge, Empty, PageHeader, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { sessionState, type SessionRow, daysAgoIso } from "@/lib/distance";

export const metadata = { title: "Cours en ligne" };

export default async function AdminOnline() {
  const { supabase, schoolId } = await requireRole("admin");
  const since = daysAgoIso(7);
  const { data } = await supabase.from("online_sessions").select(SESSION_SELECT).eq("school_id", schoolId).gte("starts_at", since).order("starts_at");
  const rows = (data ?? []) as unknown as SessionRow[];
  const ids = rows.map((r) => r.id);
  const [joins, { data: sizes }] = await Promise.all([
    allRows<{ session_id: string }>((a, b) => supabase.from("session_joins").select("session_id").in("session_id", ids).order("session_id").order("student_id").range(a, b)),
    supabase.from("class_overview").select("id, student_count").eq("school_id", schoolId),
  ]);
  const n = new Map<string, number>();
  for (const j of joins) n.set(j.session_id, (n.get(j.session_id) ?? 0) + 1);
  const size = new Map((sizes ?? []).map((c) => [c.id, Number(c.student_count)]));
  const live = rows.filter((s) => sessionState(s) === "en_cours");
  const next = rows.filter((s) => ["a_venir", "ouvert"].includes(sessionState(s)));
  const done = rows.filter((s) => sessionState(s) === "termine").reverse();
  const cancelled = rows.filter((s) => s.cancelled);
  const expected = done.reduce((a, s) => a + (size.get(s.class_id) ?? 0), 0);
  const present = done.reduce((a, s) => a + (n.get(s.id) ?? 0), 0);
  return (
    <>
      <PageHeader title="Cours en ligne" subtitle="Toutes les classes virtuelles de l'établissement (7 derniers jours et à venir)." />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="En cours maintenant" value={live.length} tone="sky" />
        <Stat label="À venir" value={next.length} />
        <Stat label="Cours donnés (7 j)" value={done.length} />
        <Stat label="Présence en ligne (7 j)" value={expected ? `${Math.round((present / expected) * 100)} %` : "—"} hint={expected ? `${present} présences sur ${expected} attendues` : undefined} />
      </div>
      {[["En cours", live], ["À venir", next], ["Terminés", done], ["Annulés", cancelled]].map(([label, list]) => (
        <div key={label as string}>
          <SectionTitle count={(list as SessionRow[]).length}>{label as string}</SectionTitle>
          {!(list as SessionRow[]).length ? <Empty>Aucun cours.</Empty> : (
            <ul className="space-y-3">
              {(list as SessionRow[]).map((s) => (
                <SessionCard key={s.id} s={s} action={s.cancelled ? undefined : sessionState(s) === "termine"
                  ? <Badge tone="sky">{n.get(s.id) ?? 0} / {size.get(s.class_id) ?? 0} présents</Badge>
                  : <ConfirmAction action={cancelSession} label="Annuler" confirmLabel="Confirmer l'annulation" hidden={{ id: s.id }} />} />
              ))}
            </ul>
          )}
        </div>
      ))}
    </>
  );
}
