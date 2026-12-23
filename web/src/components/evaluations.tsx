import { Star } from "lucide-react";
import { closeSurvey, saveSurvey } from "@/app/actions/evaluations";
import { todayDakar } from "@/lib/distance";
import { PHASE_LABEL, PHASE_TONE, starsText, type Survey } from "@/lib/evaluations";
import { fmtDate } from "@/lib/format";
import { adapt } from "@/lib/terms";
import { ConfirmAction, Field, Form, Submit } from "./form";
import { Badge } from "./ui";

/** Étoiles en lecture seule, avec remplissage partiel (3,4 sur 5). */
export function Stars({ value, size = 18 }: { value: number; size?: number }) {
  const row = (cls: string) => [1, 2, 3, 4, 5].map((n) => <Star key={n} size={size} strokeWidth={1.6} aria-hidden className={"shrink-0 " + cls} />);
  return (
    <span role="img" aria-label={starsText(value)} className="relative inline-flex align-middle">
      <span className="flex text-slate-400">{row("")}</span>
      <span className="absolute inset-y-0 left-0 flex overflow-hidden" style={{ width: `${(value / 5) * 100}%` }}>{row("fill-amber-400 text-amber-400")}</span>
    </span>
  );
}

function SurveyFields({ s, school }: { s?: Survey; school?: string }) {
  const today = todayDakar(), started = s?.phase === "ouverte";
  return (
    <>
      {school && <input type="hidden" name="ecole" value={school} />}
      {s && <input type="hidden" name="id" value={s.id} />}
      <Field name="title" label="Nom" required defaultValue={s?.title} placeholder="ex. Fin du premier trimestre" className="sm:col-span-2" />
      {started ? <input type="hidden" name="opens_on" value={s.opens_on} /> : <Field name="opens_on" label="Début" type="date" required defaultValue={s?.opens_on ?? today} />}
      <Field name="closes_on" label="Fin (jour compris)" type="date" required defaultValue={s?.closes_on} />
    </>
  );
}

/** Ouvrir une période : le même formulaire pour l'administration et le Super Admin. */
export function SurveyForm({ school }: { school?: string }) {
  return (
    <Form action={saveSurvey} className="mt-3 grid gap-3 sm:grid-cols-2" resetOnSuccess>
      <SurveyFields school={school} />
      <div className="sm:col-span-2"><Submit>Activer l&apos;évaluation</Submit></div>
    </Form>
  );
}

/** Période prévue ou ouverte : participation, prolongation, clôture. */
export function CurrentSurvey({ s, school, schoolType, children }: { s: Survey; school?: string; schoolType?: string | null; children?: React.ReactNode }) {
  const open = s.phase === "ouverte", pct = s.students ? Math.round((s.respondents / s.students) * 100) : 0;
  return (
    <section className="card space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h2 className="font-semibold text-navy">{s.title}</h2><p className="text-sm text-slate-600">Du {fmtDate(s.opens_on)} au {fmtDate(s.closes_on)}</p></div>
        <Badge tone={PHASE_TONE[s.phase]}>{PHASE_LABEL[s.phase]}</Badge>
      </div>
      {open && <div>
        <p className="text-sm text-slate-700"><strong className="text-navy">{s.respondents}</strong> {adapt("élève", schoolType)}{s.respondents > 1 ? "s" : ""} sur {s.students} {s.respondents > 1 ? "ont" : "a"} répondu ({pct} %)</p>
        <div className="mt-1.5 h-2.5 rounded-full bg-slate-100"><div className="h-full rounded-full bg-navy-600" style={{ width: `${pct}%` }} /></div>
      </div>}
      {children}
      <details><summary className="link w-fit text-sm">{open ? "Prolonger ou renommer" : "Modifier"}</summary>
        <Form action={saveSurvey} className="mt-3 grid gap-3 sm:grid-cols-2"><SurveyFields s={s} school={school} /><div className="sm:col-span-2"><Submit className="btn-primary btn-sm">Enregistrer</Submit></div></Form>
      </details>
      <div>
        <ConfirmAction action={closeSurvey} label={open ? "Clôturer maintenant" : "Annuler cette évaluation"} confirmLabel={open ? "Oui, clôturer" : "Oui, annuler"} hidden={{ id: s.id, ...(school ? { ecole: school } : {}) }} />
        {open && <p className="mt-1.5 text-xs text-slate-500">{adapt("La clôture est définitive : les élèves ne peuvent plus répondre et l'administration voit les résultats.", schoolType)}</p>}
      </div>
    </section>
  );
}
