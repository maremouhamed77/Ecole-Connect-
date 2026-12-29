import { allRows } from "@/lib/all-rows";
import Link from "next/link";
import { createEvaluation } from "@/app/actions/scolarite";
import { Field, Form, Submit } from "@/components/form";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { subjectColor } from "@/components/scolarite";
import { todayDakar } from "@/lib/distance";
import { EVAL_SELECT, fmtDay, fmtNum, PERIOD_LABEL, type Evaluation } from "@/lib/scolarite";
import { teacherContext } from "../distance-data";
import { adapt } from "@/lib/terms";

export const metadata = { title: "Notes" };

export default async function TeacherGrades() {
  const { supabase, me, options, schoolId, active } = await teacherContext();
  const tr = (x: string) => adapt(x, active.school_type);
  if (!me) return <Empty>Votre fiche enseignant n&apos;est pas encore reliée à votre compte.</Empty>;
  const { data: school } = await supabase.from("schools").select("period_type").eq("id", schoolId).maybeSingle();
  const periodType = school?.period_type ?? "semestre";
  const { data } = await supabase.from("evaluations").select(EVAL_SELECT + ", classes(name)").eq("teacher_id", me.id).order("eval_date", { ascending: false }).limit(200);
  const evals = (data ?? []) as unknown as (Evaluation & { classes: { name: string } })[];
  const ids = evals.map((e) => e.id);
  const [{ data: st }, gr] = ids.length
    ? await Promise.all([supabase.rpc("evaluation_stats", { p_ids: ids }),
      allRows<{ evaluation_id: string }>((a, b) => supabase.from("grades").select("evaluation_id").in("evaluation_id", ids).order("evaluation_id").order("student_id").range(a, b))])
    : [{ data: [] }, []];
  const stats = new Map(((st ?? []) as { evaluation_id: string; class_avg: number }[]).map((s) => [s.evaluation_id, s]));
  const counts = new Map<string, number>();
  for (const g of gr) counts.set(g.evaluation_id, (counts.get(g.evaluation_id) ?? 0) + 1);

  return (
    <>
      <PageHeader title="Notes" subtitle={tr("Créez une évaluation, saisissez les notes : élèves et parents/tuteurs les voient aussitôt, avec la moyenne de la classe.")} />
      <section className="card">
        <h2 className="mb-4 font-semibold text-navy">Nouvelle évaluation</h2>
        {!options.length ? <Empty>Aucune classe ne vous est attribuée pour le moment.</Empty> : (
          <Form action={createEvaluation} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <Field name="class_subject" label="Classe et matière" required className="lg:col-span-2">
              <select id="f-class_subject" name="class_subject" className="input" defaultValue="">
                <option value="" disabled>Choisir…</option>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </Field>
            <Field name="title" label="Intitulé" required placeholder="ex. Devoir surveillé n°1" className="lg:col-span-2" />
            <Field name="eval_date" label="Date" type="date" required defaultValue={todayDakar()} />
            <Field name="period" label="Période">
              <select id="f-period" name="period" className="input" defaultValue="1">
                {Array.from({ length: periodType === "trimestre" ? 3 : 2 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{PERIOD_LABEL(periodType, n)}</option>)}
              </select>
            </Field>
            <Field name="out_of" label="Noté sur" type="number" defaultValue={20} />
            <Field name="coefficient" label="Coefficient" type="number" defaultValue={1} />
            <div className="flex items-end lg:col-span-4"><Submit>Créer et saisir les notes</Submit></div>
          </Form>
        )}
      </section>

      <h2 className="mt-8 mb-3 font-semibold text-navy">Mes évaluations <span className="text-slate-400">({evals.length})</span></h2>
      {!evals.length ? <Empty>Aucune évaluation pour le moment.</Empty> : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>Date</th><th>Classe</th><th>Matière</th><th>Évaluation</th><th className="text-right">Barème</th><th className="text-right">Coef.</th><th className="text-right">Notes saisies</th><th className="text-right">Moyenne</th><th /></tr></thead>
            <tbody>
              {evals.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap">{fmtDay(e.eval_date)}</td>
                  <td>{e.classes.name}</td>
                  <td><span aria-hidden className={"mr-2 inline-block h-2 w-2 rounded-full " + subjectColor(e.subjects?.name)} />{e.subjects?.name}</td>
                  <td className="font-medium text-navy">{e.title}</td>
                  <td className="text-right tabular-nums">/{fmtNum(e.out_of, 0)}</td>
                  <td className="text-right tabular-nums">{fmtNum(e.coefficient)}</td>
                  <td className="text-right">{counts.get(e.id) ? <span className="tabular-nums">{counts.get(e.id)}</span> : <Badge tone="amber">À saisir</Badge>}</td>
                  <td className="text-right font-semibold tabular-nums">{fmtNum(stats.get(e.id)?.class_avg)}</td>
                  <td className="text-right"><Link href={`/enseignant/notes/${e.id}`} className="link text-sm">Saisir</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
