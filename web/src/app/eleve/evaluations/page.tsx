import { rateTeacher } from "@/app/actions/evaluations";
import { Field, Form, Submit } from "@/components/form";
import { StarInput } from "@/components/star-rating";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { REASON_MAX, teacherName, type MyTeacher } from "@/lib/evaluations";
import { fmtDate } from "@/lib/format";

export const metadata = { title: "Évaluer mes professeurs" };

export default async function RateTeachers() {
  const { supabase, schoolId } = await requireRole("student");
  const { data, error } = await supabase.rpc("my_teacher_survey").eq("school_id", schoolId);
  if (error) throw new Error(error.message);
  const list = (data ?? []) as MyTeacher[], todo = list.filter((x) => !x.done), done = list.filter((x) => x.done);
  if (!list.length) return (<><PageHeader title="Évaluer mes professeurs" /><Empty>Aucune évaluation n&apos;est ouverte en ce moment. Elle apparaîtra ici dès que votre établissement l&apos;activera.</Empty></>);
  return (
    <>
      <PageHeader title="Évaluer mes professeurs" subtitle={`${list[0].title} · jusqu'au ${fmtDate(list[0].closes_on)}`} />
      <p className="card mb-6 text-sm text-slate-600"><strong className="text-navy">Vos réponses sont anonymes.</strong> L&apos;administration lit les notes et les justifications sans savoir qui les a écrites, et vos professeurs ne les voient pas. N&apos;écrivez pas votre nom et restez respectueux. Une réponse envoyée ne peut plus être modifiée.</p>
      {!todo.length && <p role="status" className="mb-6 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800 ring-1 ring-emerald-200">Vous avez évalué tous vos professeurs. Merci !</p>}
      <ul className="grid gap-4 *:min-w-0 lg:grid-cols-2">
        {todo.map((x) => (
          <li key={x.teacher_id} className="card">
            <h2 className="font-semibold text-navy">{teacherName(x)}</h2><p className="text-sm text-slate-600">{x.subjects}</p>
            <Form action={rateTeacher} className="mt-3 space-y-3">
              <input type="hidden" name="survey" value={x.survey_id} /><input type="hidden" name="teacher" value={x.teacher_id} />
              <StarInput legend="Votre note" />
              <Field name="reason" label="Pourquoi cette note ?" required>
                <textarea name="reason" aria-label={`Pourquoi cette note pour ${teacherName(x)} ?`} rows={3} maxLength={REASON_MAX} className="input" placeholder="Expliquez en une phrase au moins ce qui va bien ou ce qui peut être amélioré." />
              </Field>
              <Submit className="btn-primary w-full sm:w-auto">Envoyer</Submit>
            </Form>
          </li>
        ))}
      </ul>
      {done.length > 0 && <section className="card mt-6"><h2 className="font-semibold text-navy">Déjà évalués</h2>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">{done.map((x) => <li key={x.teacher_id} className="flex items-center justify-between gap-3 py-2.5"><span className="text-slate-700">{teacherName(x)} <span className="text-slate-500">· {x.subjects}</span></span><Badge tone="green">Envoyé</Badge></li>)}</ul></section>}
    </>
  );
}
