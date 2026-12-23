import { saveSubjectComments } from "@/app/actions/bulletins";
import { Form, Submit } from "@/components/form";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { nbPeriods, note2, type BulletinData } from "@/lib/bulletin";
import { avgTone, PERIOD_LABEL } from "@/lib/scolarite";
import { teacherContext } from "../distance-data";
import { StudentNo } from "@/components/student-no";

export const metadata = { title: "Bulletins" };

export default async function TeacherBulletins({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, me, options, schoolId } = await teacherContext();
  if (!me) return <Empty>Votre fiche enseignant n&apos;est pas encore reliée à votre compte.</Empty>;
  if (!options.length) return (<><PageHeader title="Bulletins" /><Empty>Aucune classe ne vous est attribuée pour le moment.</Empty></>);
  const { data: school } = await supabase.from("schools").select("period_type").eq("id", schoolId).maybeSingle();
  const type = school?.period_type ?? "semestre", last = nbPeriods(type);
  const opt = options.find((o) => o.value === sp.cours) ?? options[0];
  const period = Number(sp.periode) >= 1 && Number(sp.periode) <= last ? Number(sp.periode) : 1;
  const [classId, subjectId] = opt.value.split("|");
  const [{ data: subject }, { data: live }, { data: com }, { data: state }, { data: enr }] = await Promise.all([
    supabase.from("subjects").select("name").eq("id", subjectId).maybeSingle(),
    supabase.rpc("preview_bulletins", { p_class: classId, p_period: period }),
    supabase.from("bulletin_comments").select("student_id, comment").eq("class_id", classId).eq("period", period).eq("subject_id", subjectId),
    supabase.from("bulletin_periods").select("published_at").eq("class_id", classId).eq("period", period).maybeSingle(),
    supabase.from("enrollments").select("students(id, first_name, last_name, matricule)").eq("class_id", classId).eq("status", "actif"),
  ]);
  const lineOf = new Map(((live ?? []) as { student_id: string; data: BulletinData }[]).map((x) => [x.student_id, x.data.subjects.find((l) => l.subject === subject?.name)]));
  const comOf = new Map((com ?? []).map((c) => [c.student_id, c.comment as string]));
  const students = ((enr ?? []).map((e) => e.students) as unknown as { id: string; first_name: string; last_name: string; matricule: string }[])
    .sort((a, b) => a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name));
  const closed = !!state?.published_at;
  return (
    <>
      <PageHeader title="Bulletins" subtitle="Vos appréciations par élève. Les moyennes viennent des notes déjà saisies." />
      <form method="get" className="mb-5 flex flex-wrap items-end gap-3">
        <div><label htmlFor="cours" className="label">Classe et matière</label>
          <select id="cours" name="cours" defaultValue={opt.value} className="input">{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>
        <div><label htmlFor="periode" className="label">Période</label>
          <select id="periode" name="periode" defaultValue={period} className="input">{Array.from({ length: last }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{PERIOD_LABEL(type, n)}</option>)}</select></div>
        <button className="btn-secondary">Afficher</button>
      </form>
      {closed && <p className="mb-4"><Badge tone="green">Bulletins publiés</Badge> <span className="text-sm text-slate-500">Pour corriger une appréciation, demandez à la direction de rouvrir la période.</span></p>}
      {!students.length ? <Empty>Aucun élève dans cette classe.</Empty> : (
        <Form key={`${opt.value}-${period}`} action={saveSubjectComments}>
          <input type="hidden" name="class_id" value={classId} /><input type="hidden" name="subject_id" value={subjectId} /><input type="hidden" name="period" value={period} />
          <ul className="space-y-3">
            {students.map((s) => {
              const l = lineOf.get(s.id);
              return (
                <li key={s.id} className="card grid gap-3 md:grid-cols-[240px_1fr] md:items-center">
                  <input type="hidden" name="eleve" value={s.id} />
                  <div>
                    <p className="font-semibold text-navy">{s.last_name.toUpperCase()} {s.first_name}<StudentNo value={s.matricule} /></p>
                    <p className="text-sm text-slate-500"><strong className={"tabular-nums " + avgTone(l?.avg ?? null)}>{note2(l?.avg)}</strong>/20{l ? ` · classe ${note2(l.class_avg)}` : " · pas de note"}</p>
                  </div>
                  {closed ? <p className="text-sm text-slate-600">{comOf.get(s.id) ?? "Sans appréciation."}</p>
                    : <textarea name={`comment_${s.id}`} aria-label={`Appréciation pour ${s.first_name} ${s.last_name}`} rows={2} maxLength={300} className="input" placeholder="Appréciation" defaultValue={comOf.get(s.id) ?? ""} />}
                </li>
              );
            })}
          </ul>
          {!closed && <div className="mt-5"><Submit>Enregistrer mes appréciations</Submit></div>}
        </Form>
      )}
    </>
  );
}
