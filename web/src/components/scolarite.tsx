import Link from "next/link";
import { ArrowUpRight, CalendarDays, Clock, MapPin } from "lucide-react";
import { Badge, Empty } from "./ui";
import type { Kid } from "@/lib/family";
import {
  avgTone, fmtDay, fmtNum, GRADE_STATUS, hhmm, teacherShort, WEEKDAYS,
  type Evaluation, type Grade, type Slot, type Stats, type SubjectAverage,
} from "@/lib/scolarite";
import { TZ } from "@/lib/distance";

/** Bloc du tableau de bord, avec lien « Tout voir ». */
export function Widget({ title, href, children, className = "" }: { title: string; href?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={"card flex min-w-0 flex-col " + className}>
      <header className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-semibold text-navy">{title}</h2>
        {href && <Link href={href} className="inline-flex items-center gap-1 text-xs font-medium text-electric hover:underline">Tout voir <ArrowUpRight size={14} aria-hidden /></Link>}
      </header>
      <div className="flex-1">{children}</div>
    </section>
  );
}

/** Choix de l'enfant affiché (parents de plusieurs enfants). */
export function KidSwitcher({ kids, current, path }: { kids: Kid[]; current: Kid | null; path: string }) {
  if (kids.length < 2) return null;
  return (
    <nav aria-label="Choisir l'enfant" className="mb-5 flex flex-wrap gap-2">
      {kids.map((k) => {
        const on = k.id === current?.id;
        return (
          <Link key={k.id} href={`${path}?enfant=${k.id}`} aria-current={on ? "page" : undefined}
            className={"rounded-full px-4 py-1.5 text-sm font-medium transition duration-200 " + (on ? "bg-navy text-white" : "bg-white text-navy ring-1 ring-slate-200 hover:bg-sky-50")}>
            {k.first_name}{k.matricule ? ` · N° ${k.matricule}` : ""} {k.className ? <span className={on ? "text-white/70" : "text-slate-400"}>· {k.className}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

const SUBJECT_COLORS = ["bg-electric", "bg-amber-500", "bg-emerald-500", "bg-rose-500", "bg-violet-500", "bg-cyan-500", "bg-orange-500", "bg-lime-600", "bg-fuchsia-500", "bg-slate-500"];
export function subjectColor(name: string | undefined | null) {
  let h = 0;
  for (const c of name ?? "") h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return SUBJECT_COLORS[h % SUBJECT_COLORS.length];
}

/** Cours d'une journée (liste chronologique). */
export function DaySlots({ slots, showClass = false }: { slots: Slot[]; showClass?: boolean }) {
  if (!slots.length) return <p className="text-sm text-slate-500">Pas de cours prévu ce jour-là.</p>;
  return (
    <ol className="space-y-2">
      {slots.map((s) => (
        <li key={s.id} className="flex items-stretch gap-3">
          <div className="w-12 shrink-0 text-right text-xs leading-5 text-slate-500 tabular-nums">{hhmm(s.starts)}<br />{hhmm(s.ends)}</div>
          <span aria-hidden className={"w-1 shrink-0 rounded-full " + subjectColor(s.subjects?.name)} />
          <div className="min-w-0 text-sm">
            <p className="font-semibold text-navy">{s.subjects?.name}</p>
            <p className="text-xs text-slate-500">
              {[showClass ? s.classes?.name : teacherShort(s.teachers), s.room ? `Salle ${s.room}` : null].filter(Boolean).join(" · ")}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Semaine type : une colonne par jour. */
export function WeekGrid({ slots, showClass = false, action }: { slots: Slot[]; showClass?: boolean; action?: (s: Slot) => React.ReactNode }) {
  const days = [1, 2, 3, 4, 5, 6].filter((d) => d <= 5 || slots.some((s) => s.weekday === d));
  if (!slots.length) return <Empty>Aucun cours n&apos;est encore saisi dans l&apos;emploi du temps.</Empty>;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      {days.map((d) => {
        const list = slots.filter((s) => s.weekday === d);
        return (
          <section key={d} className="card p-4">
            <h3 className="mb-3 text-sm font-semibold text-navy">{WEEKDAYS[d]}</h3>
            {!list.length ? <p className="text-xs text-slate-400">Pas de cours</p> : (
              <ul className="space-y-2">
                {list.map((s) => (
                  <li key={s.id} className="rounded-xl bg-slate-50 p-2.5 ring-1 ring-slate-200/70">
                    <div className="flex items-start gap-2">
                      <span aria-hidden className={"mt-1 h-2.5 w-2.5 shrink-0 rounded-full " + subjectColor(s.subjects?.name)} />
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="font-semibold text-navy">{s.subjects?.name}</p>
                        <p className="flex items-center gap-1 text-xs text-slate-500 tabular-nums"><Clock size={12} aria-hidden />{hhmm(s.starts)} – {hhmm(s.ends)}</p>
                        <p className="text-xs text-slate-500">{showClass ? s.classes?.name : teacherShort(s.teachers)}{s.room ? ` · Salle ${s.room}` : ""}</p>
                      </div>
                    </div>
                    {action && <div className="mt-2">{action(s)}</div>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** Affichage d'une note (ou de son statut). */
export function GradeValue({ g, outOf }: { g: Grade | undefined; outOf: number }) {
  if (!g) return <span className="text-slate-400">–</span>;
  if (g.status !== "note") return <Badge tone="slate">{GRADE_STATUS[g.status]}</Badge>;
  return (
    <span className="font-bold text-navy tabular-nums">
      {fmtNum(g.value)}<span className="text-xs font-normal text-slate-400">/{fmtNum(outOf, 0)}</span>
    </span>
  );
}

/** Liste des dernières notes. */
export function LatestGrades({ evals, grades, limit = 5 }: { evals: Evaluation[]; grades: Grade[]; limit?: number }) {
  const g = new Map(grades.map((x) => [x.evaluation_id, x]));
  const list = evals.filter((e) => g.has(e.id)).slice(0, limit);
  if (!list.length) return <p className="text-sm text-slate-500">Aucune note pour le moment.</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {list.map((e) => (
        <li key={e.id} className="flex items-center justify-between gap-3 py-2 text-sm">
          <div className="min-w-0">
            <p className="font-medium text-navy">{e.subjects?.name}</p>
            <p className="truncate text-xs text-slate-500">{e.title} · {fmtDay(e.eval_date)}</p>
          </div>
          <GradeValue g={g.get(e.id)} outOf={Number(e.out_of)} />
        </li>
      ))}
    </ul>
  );
}

/** Tableau des moyennes par matière. */
export function AveragesTable({ subjects, general, classGeneral }: { subjects: SubjectAverage[]; general: number | null; classGeneral: number | null }) {
  if (!subjects.length) return <Empty>Aucune note publiée pour cette période.</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead><tr><th>Matière</th><th className="text-right">Coef.</th><th className="text-right">Moyenne de l&apos;élève</th><th className="text-right">Moyenne de la classe</th><th className="text-right">Notes</th></tr></thead>
        <tbody>
          {subjects.map((s) => (
            <tr key={s.subjectId}>
              <td className="font-medium text-navy"><span aria-hidden className={"mr-2 inline-block h-2.5 w-2.5 rounded-full " + subjectColor(s.subject)} />{s.subject}</td>
              <td className="text-right tabular-nums">{fmtNum(s.coef)}</td>
              <td className={"text-right font-bold tabular-nums " + avgTone(s.avg)}>{fmtNum(s.avg)}</td>
              <td className="text-right tabular-nums text-slate-600">{fmtNum(s.classAvg)}</td>
              <td className="text-right tabular-nums text-slate-500">{s.count}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-slate-200">
            <td className="font-semibold text-navy">Moyenne générale</td><td />
            <td className={"text-right text-lg font-bold tabular-nums " + avgTone(general)}>{fmtNum(general)}</td>
            <td className="text-right tabular-nums text-slate-600">{fmtNum(classGeneral)}</td><td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** Notes détaillées, regroupées par matière, avec la moyenne, la plus basse et la plus haute de la classe. */
export function GradesBySubject({ evals, grades, stats }: { evals: Evaluation[]; grades: Grade[]; stats: Stats[] }) {
  const g = new Map(grades.map((x) => [x.evaluation_id, x]));
  const st = new Map(stats.map((x) => [x.evaluation_id, x]));
  const groups = new Map<string, Evaluation[]>();
  for (const e of evals) groups.set(e.subjects?.name ?? "Matière", [...(groups.get(e.subjects?.name ?? "Matière") ?? []), e]);
  if (!groups.size) return <Empty>Aucune évaluation publiée pour cette période.</Empty>;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {[...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, list]) => (
        <section key={name} className="card">
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-navy"><span aria-hidden className={"h-2.5 w-2.5 rounded-full " + subjectColor(name)} />{name}</h3>
          <ul className="divide-y divide-slate-100">
            {list.map((e) => {
              const s = st.get(e.id);
              const mine = g.get(e.id);
              return (
                <li key={e.id} className="py-2.5 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800">{e.title}</p>
                      <p className="text-xs text-slate-500">{fmtDay(e.eval_date)} · coef. {fmtNum(e.coefficient)}{e.teachers ? ` · ${teacherShort(e.teachers)}` : ""}</p>
                    </div>
                    <GradeValue g={mine} outOf={Number(e.out_of)} />
                  </div>
                  {s && s.graded > 0 && (
                    <p className="mt-1 text-xs text-slate-500 tabular-nums">
                      Classe : moyenne {fmtNum(s.class_avg)} · plus basse {fmtNum(s.class_min)} · plus haute {fmtNum(s.class_max)}
                    </p>
                  )}
                  {mine?.comment && <p className="mt-1 rounded-lg bg-sky-50 px-2.5 py-1.5 text-xs text-navy">{mine.comment}</p>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function EventDate({ iso }: { iso: string }) {
  const d = new Date(iso);
  return (
    <span className="grid w-12 shrink-0 place-items-center rounded-xl bg-sky-50 py-1.5 text-center leading-tight text-navy ring-1 ring-sky-100">
      <span className="text-lg font-bold">{d.toLocaleDateString("fr-FR", { day: "numeric", timeZone: TZ })}</span>
      <span className="text-[11px] uppercase">{d.toLocaleDateString("fr-FR", { month: "short", timeZone: TZ })}</span>
    </span>
  );
}

export function EventItem({ e, action }: { e: { title: string; description: string | null; starts_at: string; ends_at: string | null; location: string | null; classes: { name: string } | null }; action?: React.ReactNode }) {
  const time = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).replace(":", "h");
  return (
    <li className="flex gap-3 py-2.5">
      <EventDate iso={e.starts_at} />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-navy">{e.title}</p>
        <p className="flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1"><CalendarDays size={12} aria-hidden />{time(e.starts_at)}{e.ends_at ? ` – ${time(e.ends_at)}` : ""}</span>
          {e.location && <span className="inline-flex items-center gap-1"><MapPin size={12} aria-hidden />{e.location}</span>}
          {e.classes && <span>{e.classes.name}</span>}
        </p>
        {e.description && <p className="mt-1 text-slate-600">{e.description}</p>}
      </div>
      {action}
    </li>
  );
}
