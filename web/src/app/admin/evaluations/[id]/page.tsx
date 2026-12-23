import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Stars } from "@/components/evaluations";
import { Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { MIN_ANSWERS, starsText, teacherName, type Survey, type TeacherResult } from "@/lib/evaluations";
import { fmtDate } from "@/lib/format";
import { adapt } from "@/lib/terms";

export const metadata = { title: "Résultats de l'évaluation" };

export default async function Results({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, schoolId, active } = await requireRole("admin");
  const { data: list } = await supabase.rpc("teacher_survey_list", { p_school: schoolId });
  const s = ((list ?? []) as Survey[]).find((x) => x.id === id);
  if (!s) notFound();
  if (s.phase !== "close") redirect("/admin/evaluations");
  const { data, error } = await supabase.rpc("teacher_survey_results", { p_id: id });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as TeacherResult[], shown = rows.filter((r) => r.average !== null), few = rows.filter((r) => r.average === null);
  return (
    <>
      <Link href="/admin/evaluations" className="link text-sm">← Évaluation des professeurs</Link>
      <PageHeader title={s.title} subtitle={adapt(`Du ${fmtDate(s.opens_on)} au ${fmtDate(s.closed_at ?? s.closes_on)} · ${s.respondents} élève${s.respondents > 1 ? "s" : ""} sur ${s.students} · ${s.answers} note${s.answers > 1 ? "s" : ""}`, active.school_type)} />
      {!shown.length && <Empty>{`Aucun professeur n'a reçu au moins ${MIN_ANSWERS} notes : il n'y a pas de résultat à afficher.`}</Empty>}
      <ul className="grid items-start gap-4 *:min-w-0 lg:grid-cols-2">
        {shown.map((r) => (
          <li key={r.teacher_id} className="card">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><h2 className="font-semibold text-navy">{teacherName(r)}</h2><p className="text-sm text-slate-600">{r.subjects}</p></div>
              <div className="text-right"><p className="text-2xl font-bold text-navy tabular-nums">{Number(r.average).toLocaleString("fr-FR", { minimumFractionDigits: 1 })}<span className="text-sm font-medium text-slate-500"> / 5</span></p><Stars value={Number(r.average)} /></div>
            </div>
            <ul className="mt-4 space-y-1.5 text-xs">
              {[5, 4, 3, 2, 1].map((n) => { const c = r.spread![n - 1]; return (
                <li key={n} className="flex items-center gap-2"><span className="w-14 shrink-0 text-slate-600">{n} étoile{n > 1 ? "s" : ""}</span>
                  <span className="h-2 flex-1 rounded-full bg-slate-100"><span className="block h-full rounded-full bg-amber-400" style={{ width: `${(c / r.answers) * 100}%` }} /></span>
                  <span className="w-6 text-right tabular-nums text-slate-700">{c}</span></li>); })}
            </ul>
            <p className="mt-2 text-xs text-slate-500">{adapt(`${r.answers} note${r.answers > 1 ? "s" : ""} sur ${r.students} élève${r.students > 1 ? "s" : ""}`, active.school_type)}</p>
            <details className="mt-3"><summary className="link w-fit text-sm">Lire les justifications</summary>
              <ul tabIndex={0} className="mt-2 max-h-80 divide-y divide-slate-100 overflow-y-auto pr-2 text-sm">{r.reasons!.map((x, i) => <li key={i} className="py-2.5"><Stars value={x.stars} size={13} /><span className="sr-only">{starsText(x.stars)}</span><p className="mt-1 break-words whitespace-pre-line text-slate-700">{x.reason}</p></li>)}</ul></details>
          </li>
        ))}
      </ul>
      {few.length > 0 && <section className="card mt-6">
        <h2 className="font-semibold text-navy">{`Moins de ${MIN_ANSWERS} notes`}</h2>
        <p className="mt-1 text-sm text-slate-600">Résultats non affichés, pour garder les réponses anonymes.</p>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">{few.map((r) => <li key={r.teacher_id} className="flex justify-between gap-3 py-2"><span className="text-slate-700">{teacherName(r)} <span className="text-slate-500">· {r.subjects}</span></span><span className="shrink-0 tabular-nums text-slate-600">{r.answers} note{r.answers > 1 ? "s" : ""}</span></li>)}</ul>
      </section>}
    </>
  );
}
