import Link from "next/link";
import { CurrentSurvey, SurveyForm } from "@/components/evaluations";
import { Badge, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { MIN_ANSWERS, PHASE_LABEL, PHASE_TONE, type Survey } from "@/lib/evaluations";
import { fmtDate } from "@/lib/format";
import { adapt } from "@/lib/terms";

export const metadata = { title: "Évaluation des professeurs" };

export default async function Evaluations() {
  const { supabase, schoolId, active } = await requireRole("admin");
  const t = (x: string) => adapt(x, active.school_type);
  const { data, error } = await supabase.rpc("teacher_survey_list", { p_school: schoolId });
  if (error) throw new Error(error.message);
  const all = (data ?? []) as Survey[];
  const current = all.filter((s) => s.phase === "ouverte" || s.phase === "prevue").reverse(), past = all.filter((s) => !current.includes(s));
  const open = current.find((s) => s.phase === "ouverte");
  const { data: part } = open ? await supabase.rpc("teacher_survey_participation", { p_id: open.id }) : { data: null };
  const classes = (part ?? []) as { class_id: string; class_name: string; students: number; respondents: number }[];
  return (
    <>
      <PageHeader title="Évaluation des professeurs" subtitle={t("Les élèves notent leurs professeurs de 1 à 5 étoiles et justifient chaque note, seulement pendant la période que vous activez.")} />
      <div className="grid gap-6 *:min-w-0 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          {current.map((s) => (
            <CurrentSurvey key={s.id + s.closes_on + s.title} s={s} schoolType={active.school_type}>
              {s === open && classes.length > 0 && <details><summary className="link w-fit text-sm">Participation par classe</summary>
                <ul className="mt-2 divide-y divide-slate-100 text-sm">{classes.map((c) => <li key={c.class_id} className="flex justify-between gap-3 py-2"><span className="text-slate-700">{c.class_name}</span><span className="tabular-nums text-slate-600">{c.respondents} sur {c.students}</span></li>)}</ul>
              </details>}
            </CurrentSurvey>
          ))}
          <section className="card">
            <h2 className="font-semibold text-navy">{current.length ? "Prévoir une autre période" : "Activer une évaluation"}</h2>
            {!current.length && <p className="mt-1 text-sm text-slate-600">{t("Aucune évaluation n'est active : les élèves ne voient rien pour le moment.")}</p>}
            <SurveyForm />
          </section>
        </div>
        <div className="space-y-6 lg:col-span-2">
          <section className="card">
            <h2 className="font-semibold text-navy">Résultats</h2>
            {!past.length ? <p className="mt-2 text-sm text-slate-500">Ils s&apos;affichent ici après la clôture.</p> : (
              <ul className="mt-2 divide-y divide-slate-100 text-sm">{past.map((s) => (
                <li key={s.id} className="flex items-start justify-between gap-3 py-3">
                  <span>{s.phase === "close" ? <Link href={`/admin/evaluations/${s.id}`} className="link">{s.title}</Link> : <span className="text-slate-600">{s.title}</span>}
                    <span className="block text-xs text-slate-500">Du {fmtDate(s.opens_on)} au {fmtDate(s.closed_at && s.phase === "close" ? s.closed_at : s.closes_on)}{s.phase === "close" ? ` · ${s.answers} note${s.answers > 1 ? "s" : ""}` : ""}</span></span>
                  <Badge tone={PHASE_TONE[s.phase]}>{PHASE_LABEL[s.phase]}</Badge>
                </li>))}</ul>
            )}
          </section>
          <section className="card text-sm text-slate-600">
            <h2 className="font-semibold text-navy">Réponses anonymes</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>{t("Vous voyez combien d'élèves ont répondu, jamais lesquels.")}</li>
              <li>{`Un professeur qui a reçu moins de ${MIN_ANSWERS} notes n'a pas de résultat affiché, pour qu'on ne puisse reconnaître personne.`}</li>
              <li>Seule l&apos;administration voit les résultats. Les professeurs n&apos;y ont pas accès.</li>
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
