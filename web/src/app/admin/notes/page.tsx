import Link from "next/link";
import { subjectColor } from "@/components/scolarite";
import { Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { EVAL_SELECT, fmtDay, fmtNum, teacherShort, type Evaluation } from "@/lib/scolarite";
import { currentClasses } from "@/lib/school";

export const metadata = { title: "Notes" };

export default async function AdminGrades({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, schoolId } = await requireRole("admin");
  const classes = await currentClasses(supabase, schoolId);
  if (!classes.length) return (<><PageHeader title="Notes" /><Empty>Créez d&apos;abord vos classes de l&apos;année en cours. <Link href="/admin/classes" className="link">Créer mes classes</Link></Empty></>);
  const classId = classes.some((c) => c.id === sp.classe) ? sp.classe! : classes[0].id;
  const { data } = await supabase.from("evaluations").select(EVAL_SELECT).eq("class_id", classId).order("eval_date", { ascending: false });
  const evals = (data ?? []) as unknown as Evaluation[];
  const { data: st } = evals.length ? await supabase.rpc("evaluation_stats", { p_ids: evals.map((e) => e.id) }) : { data: [] };
  const stats = new Map(((st ?? []) as { evaluation_id: string; class_avg: number; class_min: number; class_max: number; graded: number }[]).map((s) => [s.evaluation_id, s]));

  return (
    <>
      <PageHeader title="Notes" subtitle="Suivi des évaluations saisies par les enseignants, classe par classe." />
      <form method="get" className="mb-5 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="classe" className="label">Classe</label>
          <select id="classe" name="classe" defaultValue={classId} className="input min-w-48">
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <button className="btn-secondary">Afficher</button>
      </form>
      {!evals.length ? <Empty>Aucune évaluation saisie pour cette classe.</Empty> : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>Date</th><th>Matière</th><th>Évaluation</th><th>Enseignant</th><th className="text-right">Coef.</th><th className="text-right">Notes</th><th className="text-right">Moyenne</th><th className="text-right">Min</th><th className="text-right">Max</th></tr></thead>
            <tbody>
              {evals.map((e) => {
                const s = stats.get(e.id);
                const k = (v: number | null | undefined) => (v === null || v === undefined ? null : (Number(v) * 20) / Number(e.out_of));
                return (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap">{fmtDay(e.eval_date)}</td>
                    <td><span aria-hidden className={"mr-2 inline-block h-2 w-2 rounded-full " + subjectColor(e.subjects?.name)} />{e.subjects?.name}</td>
                    <td className="font-medium text-navy">{e.title}</td>
                    <td>{teacherShort(e.teachers)}</td>
                    <td className="text-right tabular-nums">{fmtNum(e.coefficient)}</td>
                    <td className="text-right tabular-nums">{s?.graded ?? 0}</td>
                    <td className="text-right font-semibold tabular-nums">{fmtNum(k(s?.class_avg))}</td>
                    <td className="text-right tabular-nums">{fmtNum(k(s?.class_min))}</td>
                    <td className="text-right tabular-nums">{fmtNum(k(s?.class_max))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="border-t border-slate-100 p-3 text-xs text-slate-500">Moyenne, minimum et maximum ramenés sur 20.</p>
        </div>
      )}
    </>
  );
}
