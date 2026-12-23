import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Badge } from "./ui";
import { GradeValue } from "./scolarite";
import type { Kid } from "@/lib/family";
import { loadAttendance, loadGrades, type AttendanceRow } from "@/lib/family-data";
import { ATT_KIND, averages, avgTone, fmtDay, fmtNum, hhmm, PERIOD_LABEL, teacherShort } from "@/lib/scolarite";

const tab = (on: boolean) => "rounded-full px-3 py-1 text-xs font-medium transition " + (on ? "bg-navy text-white" : "bg-white text-navy ring-1 ring-slate-200 hover:bg-sky-50");
const COLS = "grid grid-cols-[5.5rem_1fr_3.5rem] items-center gap-x-3 sm:grid-cols-[7rem_1fr_3rem_4rem_4rem]";

/** Notes de l'année sur la fiche de l'élève : toutes les matières de sa classe, représentées par leur seul code. */
export async function StudentGrades({ supabase, schoolId, kid, periodType, period: asked }: {
  supabase: SupabaseClient; schoolId: string; kid: Kid; periodType?: string | null; period: number;
}) {
  const periods = periodType === "trimestre" ? [1, 2, 3] : [1, 2];
  const period = periods.includes(asked) ? asked : undefined;
  const [g, { data: subjects }] = await Promise.all([
    loadGrades(supabase, kid, period),
    supabase.from("subjects").select("id, code, name").eq("school_id", schoolId).order("code"),
  ]);
  const { subjects: avgs, general, classGeneral } = averages(g.evals, g.grades, g.stats, g.coefs);
  const avg = new Map(avgs.map((a) => [a.subjectId, a])), mine = new Map(g.grades.map((x) => [x.evaluation_id, x])), stats = new Map(g.stats.map((x) => [x.evaluation_id, x]));
  const rows = (subjects ?? []).filter((s) => g.coefs.has(s.id) || avg.has(s.id));
  const href = (p?: number) => `/admin/eleves/${kid.id}${p ? `?periode=${p}` : ""}#notes`;
  return (
    <section id="notes" className="card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-navy">Notes par matière</h2>
        {kid.classId && (
          <nav aria-label="Période" className="flex flex-wrap gap-1.5">
            <Link href={href()} scroll={false} aria-current={period ? undefined : "page"} className={tab(!period)}>Toute l&apos;année</Link>
            {periods.map((p) => <Link key={p} href={href(p)} scroll={false} aria-current={period === p ? "page" : undefined} className={tab(period === p)}>{PERIOD_LABEL(periodType, p)}</Link>)}
          </nav>
        )}
      </div>
      {!kid.classId ? <p className="mt-3 text-sm text-slate-500">Affectez d&apos;abord une classe pour voir les matières et les notes.</p>
        : !rows.length ? <p className="mt-3 text-sm text-slate-500">Aucune matière dans cette classe. <Link href={`/admin/classes/${kid.classId}`} className="link">Ajouter des matières</Link></p> : (
          <>
            <div className={COLS + " mt-4 border-b border-slate-200 pb-2 text-xs font-medium text-slate-500"}>
              <span>Matière</span><span>Notes</span><span className="hidden text-right sm:block">Coef.</span><span className="text-right">Moy.</span><span className="hidden text-right sm:block">Classe</span>
            </div>
            <ul className="divide-y divide-slate-100">
              {rows.map((s) => {
                const a = avg.get(s.id), list = g.evals.filter((e) => e.subject_id === s.id && mine.has(e.id));
                const line = (
                  <>
                    <span className="truncate font-mono text-sm font-bold text-navy" title={s.name}>{s.code}</span>
                    <span className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
                      {list.length ? list.map((e) => <GradeValue key={e.id} g={mine.get(e.id)} outOf={Number(e.out_of)} />) : <span className="text-slate-500">Pas encore de note</span>}
                    </span>
                    <span className="hidden text-right text-sm tabular-nums text-slate-500 sm:block">{fmtNum(g.coefs.get(s.id) ?? 1)}</span>
                    <span className={"text-right font-bold tabular-nums " + avgTone(a?.avg ?? null)}>{fmtNum(a?.avg)}</span>
                    <span className="hidden text-right text-sm tabular-nums text-slate-500 sm:block">{fmtNum(a?.classAvg)}</span>
                  </>
                );
                return (
                  <li key={s.id} data-code={s.code}>
                    {!list.length ? <div className={COLS + " py-2.5"}>{line}</div> : (
                      <details className="group">
                        <summary className={COLS + " cursor-pointer list-none rounded-lg py-2.5 hover:bg-slate-50 [&::-webkit-details-marker]:hidden"}>{line}</summary>
                        <ul className="mb-3 space-y-2 rounded-xl bg-slate-50 p-3 text-sm">
                          {list.map((e) => (
                            <li key={e.id} className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="font-medium text-slate-800">{e.title}</p>
                                <p className="text-xs text-slate-500">{[fmtDay(e.eval_date), `coef. ${fmtNum(e.coefficient)}`, teacherShort(e.teachers), stats.get(e.id)?.graded ? `classe ${fmtNum(stats.get(e.id)!.class_avg)}` : ""].filter(Boolean).join(" · ")}</p>
                                {mine.get(e.id)?.comment && <p className="mt-0.5 text-xs text-slate-600">{mine.get(e.id)!.comment}</p>}
                              </div>
                              <GradeValue g={mine.get(e.id)} outOf={Number(e.out_of)} />
                            </li>
                          ))}
                          <li><Link href={`/admin/matieres/${s.id}`} className="link text-xs">Fiche de la matière</Link></li>
                        </ul>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className={COLS + " border-t-2 border-slate-200 pt-3"}>
              <span className="col-span-2 text-sm font-semibold text-navy sm:col-span-3">Moyenne générale</span>
              <span className={"text-right text-lg font-bold tabular-nums " + avgTone(general)}>{fmtNum(general)}</span>
              <span className="hidden text-right text-sm tabular-nums text-slate-500 sm:block">{fmtNum(classGeneral)}</span>
            </div>
            <p className="mt-3 text-xs text-slate-500">Moyennes sur 20, sur les évaluations publiées. Touchez une ligne pour voir la date et le détail de chaque note.</p>
          </>
        )}
    </section>
  );
}

function AttendanceLine({ a }: { a: AttendanceRow }) {
  const when = a.kind === "retard" ? [a.starts && hhmm(a.starts), a.minutes && `${a.minutes} min`] : [a.starts ? `${hhmm(a.starts)}${a.ends ? `–${hhmm(a.ends)}` : ""}` : "journée"];
  return (
    <li className="flex items-start justify-between gap-3 py-2 text-sm">
      <div className="min-w-0">
        <p><span className="font-medium text-navy">{ATT_KIND[a.kind]}</span> <span className="text-slate-500">· {[fmtDay(a.day), ...when].filter(Boolean).join(" · ")}</span></p>
        {(a.reason || a.family_reason) && <p className="text-xs text-slate-500">{a.reason ?? `Motif reçu : ${a.family_reason}`}</p>}
      </div>
      {a.justified ? <Badge tone="green">Justifié{a.kind === "absence" ? "e" : ""}</Badge> : a.family_reason ? <Badge tone="amber">À valider</Badge> : <Badge tone="red">Non justifié{a.kind === "absence" ? "e" : ""}</Badge>}
    </li>
  );
}

/** Absences et retards datés de l'année en cours. */
export async function StudentAttendance({ supabase, studentId, since }: { supabase: SupabaseClient; studentId: string; since?: string }) {
  const rows = (await loadAttendance(supabase, studentId)).filter((a) => !since || a.day >= since);
  const abs = rows.filter((a) => a.kind === "absence"), late = rows.length - abs.length, open = abs.filter((a) => !a.justified).length;
  return (
    <section id="absences" className="card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-navy">Absences et retards</h2>
        {rows.length > 0 && <Link href={`/admin/absences?eleve=${studentId}`} className="btn-secondary btn-sm">Traiter ou corriger</Link>}
      </div>
      {!rows.length ? <p className="mt-3 text-sm text-slate-500">Aucune absence ni aucun retard cette année.</p> : (
        <>
          <p className="mt-1 text-sm text-slate-500">Cette année : {abs.length} absence{abs.length > 1 ? "s" : ""}, dont {open} non justifiée{open > 1 ? "s" : ""}, et {late} retard{late > 1 ? "s" : ""}.</p>
          <ul className="mt-2 divide-y divide-slate-100">{rows.slice(0, 6).map((a) => <AttendanceLine key={a.id} a={a} />)}</ul>
          {rows.length > 6 && (
            <details><summary className="btn-secondary btn-sm mt-2 w-fit">Voir les {rows.length - 6} plus anciens</summary>
              <ul className="mt-2 divide-y divide-slate-100">{rows.slice(6).map((a) => <AttendanceLine key={a.id} a={a} />)}</ul></details>
          )}
        </>
      )}
    </section>
  );
}
