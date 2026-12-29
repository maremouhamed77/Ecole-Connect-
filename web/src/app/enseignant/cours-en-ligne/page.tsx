import { allRows } from "@/lib/all-rows";
import Link from "next/link";
import { cancelSession, createSession } from "@/app/actions/distance";
import { SESSION_SELECT, SectionTitle, SessionCard } from "@/components/distance";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { Empty, PageHeader } from "@/components/ui";
import { roomLink, sessionState, todayDakar, type SessionRow, daysAgoIso } from "@/lib/distance";
import { teacherContext } from "../distance-data";

export const metadata = { title: "Cours en ligne" };

export default async function TeacherOnline() {
  const { supabase, me, options } = await teacherContext();
  if (!me) return <Empty>Votre fiche enseignant n&apos;est pas encore reliée à votre compte.</Empty>;
  const since = daysAgoIso(30);
  const { data } = await supabase.from("online_sessions").select(SESSION_SELECT).eq("teacher_id", me.id).gte("starts_at", since).order("starts_at");
  const rows = (data ?? []) as unknown as SessionRow[];
  const upcoming = rows.filter((s) => ["a_venir", "ouvert", "en_cours"].includes(sessionState(s)));
  const past = rows.filter((s) => !upcoming.includes(s)).reverse();
  const ids = rows.map((r) => r.id);
  const joins = await allRows<{ session_id: string }>((a, b) => supabase.from("session_joins").select("session_id").in("session_id", ids).order("session_id").order("student_id").range(a, b));
  const joinCount = new Map<string, number>();
  for (const j of joins) joinCount.set(j.session_id, (joinCount.get(j.session_id) ?? 0) + 1);

  return (
    <>
      <PageHeader title="Cours en ligne" subtitle="Classes virtuelles en direct : vos élèves rejoignent depuis leur téléphone ou leur ordinateur." />
      <section className="card">
        <h2 className="mb-4 font-semibold text-navy">Programmer un cours</h2>
        {!options.length ? <Empty>Aucune classe ne vous est attribuée pour le moment.</Empty> : (
          <Form action={createSession} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" resetOnSuccess>
            <Field name="class_subject" label="Classe et matière" required className="lg:col-span-2">
              <select id="f-class_subject" name="class_subject" className="input" defaultValue="">
                <option value="" disabled>Choisir…</option>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </Field>
            <Field name="title" label="Titre du cours" required placeholder="ex. Chapitre 3 : les fonctions" className="lg:col-span-2" />
            <Field name="date" label="Date" type="date" required defaultValue={todayDakar()} />
            <Field name="time" label="Heure (Dakar)" type="time" required />
            <Field name="duration" label="Durée">
              <select id="f-duration" name="duration" className="input" defaultValue="60">
                {[30, 45, 60, 90, 120, 180].map((m) => <option key={m} value={m}>{m} minutes</option>)}
              </select>
            </Field>
            <Field name="link_mode" label="Salle de visioconférence">
              <select id="f-link_mode" name="link_mode" className="input" defaultValue="jitsi">
                <option value="jitsi">Créer une salle automatiquement (Jitsi, gratuit)</option>
                <option value="manuel">J&apos;utilise mon lien (Meet, Zoom, Teams…)</option>
              </select>
            </Field>
            <Field name="meeting_url" label="Votre lien (si vous utilisez le vôtre)" placeholder="https://meet.google.com/…" className="lg:col-span-2" />
            <Field name="notes" label="Consignes (facultatif)" placeholder="ex. Préparez l'exercice 4 page 52" className="lg:col-span-2" />
            <div className="lg:col-span-4"><Submit>Programmer le cours</Submit></div>
          </Form>
        )}
      </section>

      <div className="mt-6 rounded-2xl bg-sky-100 p-4 text-sm text-slate-700 ring-1 ring-sky-200">
        <p className="font-semibold text-navy">Comment se passe un cours avec la salle Jitsi gratuite ?</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>À l&apos;heure du cours, touchez « Ouvrir la salle ». Elle s&apos;ouvre dans le navigateur, sans application à installer.</li>
          <li>Jitsi vous demande de vous identifier comme organisateur avec un compte Google ou Microsoft : touchez « Se connecter ». Cela ne vous est demandé qu&apos;une fois.</li>
          <li>Vos élèves entrent ensuite sans compte, avec le bouton « Rejoindre le cours » de leur espace. Leur présence est notée automatiquement.</li>
        </ol>
        <p className="mt-2 text-slate-500">Vous préférez Google Meet, Zoom ou Teams ? Choisissez « J&apos;utilise mon lien » et collez votre lien.</p>
      </div>

      <SectionTitle count={upcoming.length}>À venir et en cours</SectionTitle>
      {!upcoming.length ? <Empty>Aucun cours programmé.</Empty> : (
        <ul className="space-y-3">
          {upcoming.map((s) => (
            <SessionCard key={s.id} s={s} action={<>
              <a href={roomLink(s.meeting_url, `${me.first_name} ${me.last_name ?? ""}`.trim())} target="_blank" rel="noopener noreferrer" className="btn-primary">Ouvrir la salle</a>
              <ConfirmAction action={cancelSession} label="Annuler" confirmLabel="Confirmer l'annulation" hidden={{ id: s.id }} />
            </>} />
          ))}
        </ul>
      )}
      <SectionTitle count={past.length}>Cours passés (30 derniers jours)</SectionTitle>
      {!past.length ? <Empty>Aucun cours passé.</Empty> : (
        <ul className="space-y-3">
          {past.map((s) => (
            <SessionCard key={s.id} s={s} action={!s.cancelled &&
              <Link href={`/enseignant/cours-en-ligne/${s.id}`} className="btn-secondary btn-sm">Présence : {joinCount.get(s.id) ?? 0} élève(s)</Link>} />
          ))}
        </ul>
      )}
    </>
  );
}
