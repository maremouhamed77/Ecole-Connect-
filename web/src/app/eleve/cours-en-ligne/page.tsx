import { JoinButton, SESSION_SELECT, SectionTitle, SessionCard } from "@/components/distance";
import { Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { sessionState, type SessionRow, daysAgoIso } from "@/lib/distance";
import { familyKids } from "@/lib/family";

export const metadata = { title: "Cours en ligne" };

const INFO: Record<string, string> = {
  "pas-encore": "Ce cours n'a pas encore commencé : le bouton s'active 15 minutes avant le début.",
  termine: "Ce cours est terminé.", annule: "Ce cours a été annulé.", introuvable: "Cours introuvable.",
};

export default async function StudentOnline({ searchParams }: { searchParams: Promise<{ info?: string }> }) {
  const { info } = await searchParams;
  const { supabase, schoolId, user } = await requireRole("student");
  const [me] = await familyKids(supabase, schoolId, { userId: user.id });
  if (!me) return <Empty>Votre dossier n&apos;est pas encore relié à votre compte.</Empty>;
  if (!me.classId) return <Empty>Vous n&apos;êtes inscrit(e) dans aucune classe cette année.</Empty>;
  const since = daysAgoIso(14);
  const { data } = await supabase.from("online_sessions").select(SESSION_SELECT).eq("class_id", me.classId).gte("starts_at", since).order("starts_at");
  const rows = (data ?? []) as unknown as SessionRow[];
  const { data: joins } = await supabase.from("session_joins").select("session_id").eq("student_id", me.id);
  const joined = new Set((joins ?? []).map((j) => j.session_id));
  const live = rows.filter((s) => ["ouvert", "en_cours"].includes(sessionState(s)));
  const next = rows.filter((s) => sessionState(s) === "a_venir");
  const past = rows.filter((s) => ["termine", "annule"].includes(sessionState(s))).reverse();
  return (
    <>
      <PageHeader title="Cours en ligne" subtitle={`Classe ${me.className} · rejoignez vos cours en direct depuis votre téléphone`} />
      {info && INFO[info] && <p role="status" className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">{INFO[info]}</p>}
      <p className="mb-4 rounded-xl bg-sky-100 px-4 py-3 text-sm text-slate-700 ring-1 ring-sky-200">
        Le cours s&apos;ouvre dans votre navigateur, sans compte ni application. Si la page affiche « en attente de l&apos;organisateur », votre enseignant n&apos;a pas encore ouvert la salle : restez sur la page, vous entrerez dès qu&apos;il arrive.
      </p>
      <SectionTitle count={live.length}>En ce moment</SectionTitle>
      {!live.length ? <Empty>Aucun cours en direct pour l&apos;instant.</Empty> : (
        <ul className="space-y-3">{live.map((s) => <SessionCard key={s.id} s={s} action={<JoinButton s={s} joined={joined.has(s.id)} />} />)}</ul>
      )}
      <SectionTitle count={next.length}>Prochains cours</SectionTitle>
      {!next.length ? <Empty>Aucun cours programmé.</Empty> : (
        <ul className="space-y-3">{next.map((s) => <SessionCard key={s.id} s={s} action={<JoinButton s={s} joined={false} />} />)}</ul>
      )}
      <SectionTitle count={past.length}>Cours passés (14 derniers jours)</SectionTitle>
      {!past.length ? <Empty>Aucun cours passé.</Empty> : (
        <ul className="space-y-3">{past.map((s) => <SessionCard key={s.id} s={s} action={<JoinButton s={s} joined={joined.has(s.id)} />} />)}</ul>
      )}
      <p className="mt-6 text-xs text-slate-500">Votre présence est enregistrée quand vous cliquez sur « Rejoindre le cours ». Une connexion 3G suffit en général ; coupez votre caméra si la connexion est faible.</p>
    </>
  );
}
