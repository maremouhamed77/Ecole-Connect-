import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock3, FolderOpen, Video } from "lucide-react";
import { justifyAbsence } from "@/app/actions/scolarite";
import { Field, Form, Submit } from "./form";
import {
  AveragesTable, DaySlots, EventItem, GradesBySubject, KidSwitcher, LatestGrades, WeekGrid, Widget,
} from "./scolarite";
import { Badge, Empty, PageHeader } from "./ui";
import { WORK_SELECT } from "./distance";
import {
  familyContext, loadAttendance, loadEvents, loadGrades, loadInfos, loadTimetable, type FamilyRole,
} from "@/lib/family-data";
import { averages, ATT_KIND, avgTone, fmtDay, fmtNum, hhmm, PERIOD_LABEL, weekdayDakar, WEEKDAYS } from "@/lib/scolarite";
import { daysAgoIso, fmtShort, sessionState, todayDakar, type SessionRow, type WorkRow } from "@/lib/distance";
import { SESSION_SELECT } from "./distance";
import { fmtDateTime } from "@/lib/format";
import { hello as helloAdult, lastNameOf } from "@/lib/civilite";
import { kidName } from "@/lib/family";
import { adapt, isAdultSchool } from "@/lib/terms";

type Props = { role: FamilyRole; searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function NoKid({ role }: { role: FamilyRole }) {
  return <Empty>{role === "parent" ? "Aucun enfant inscrit dans une classe cette année. Contactez le secrétariat." : "Vous n'êtes inscrit dans aucune classe cette année. Contactez le secrétariat."}</Empty>;
}

// ------------------------------------------------------------------ Accueil (tableau de bord)
export async function FamilyHome({ role, searchParams }: Props) {
  const sp = await searchParams;
  const { supabase, kids, kid, base, schoolId, active, profile } = await familyContext(role, sp.enfant);
  const canJustify = role === "parent" || isAdultSchool(active.school_type);
  const q = kid && kids.length > 1 ? `?enfant=${kid.id}` : "";
  const me = role === "parent"
    ? (await supabase.from("parents").select("last_name, civility").eq("school_id", schoolId).eq("user_id", profile?.id ?? "").maybeSingle()).data
    : null;
  const hello = role === "parent"
    ? helloAdult(me?.civility ?? (profile as { civility?: string | null })?.civility, me?.last_name ?? lastNameOf(profile?.full_name))
    : `Bonjour ${kid?.first_name ?? ""}`;
  if (!kid?.classId) return (<><PageHeader title={hello} subtitle={active.school_name} /><NoKid role={role} /></>);

  const today = weekdayDakar();
  const showDay = today >= 1 && today <= 6 ? today : 1;
  const nowIso = new Date().toISOString();
  const [slots, g, att, infos, events, works, sessions, { data: docs }] = await Promise.all([
    loadTimetable(supabase, kid.classId),
    loadGrades(supabase, kid),
    loadAttendance(supabase, kid.id),
    loadInfos(supabase, schoolId, 4),
    loadEvents(supabase, schoolId, daysAgoIso(1), 5),
    supabase.from("assignments").select(WORK_SELECT).eq("class_id", kid.classId).eq("kind", "devoir").gte("due_at", nowIso).order("due_at").limit(6),
    supabase.from("online_sessions").select(SESSION_SELECT).eq("class_id", kid.classId).eq("cancelled", false)
      .gte("starts_at", daysAgoIso(1 / 3)).order("starts_at").limit(3),
    // Vide pour un élève de collège ou de lycée : seul le responsable voit les pièces du dossier
    supabase.rpc("my_documents").eq("student_id", kid.id).eq("status", "manquant"),
  ]);
  const { general } = averages(g.evals, g.grades, g.stats, g.coefs);
  const toJustify = att.filter((a) => a.kind === "absence" && !a.justified && !a.family_reason);
  const workRows = (works.data ?? []) as unknown as WorkRow[];
  const { data: subs } = workRows.length
    ? await supabase.from("submissions").select("assignment_id").eq("student_id", kid.id).in("assignment_id", workRows.map((w) => w.id))
    : { data: [] };
  const done = new Set((subs ?? []).map((s) => s.assignment_id));
  const live = ((sessions.data ?? []) as unknown as SessionRow[]).filter((s) => sessionState(s) !== "termine");

  return (
    <>
      <PageHeader title={hello} subtitle={`${role === "parent" ? `Scolarité de ${kidName(kid)}` : kidName(kid)} · ${kid.className} · ${active.school_name}`} />
      <KidSwitcher kids={kids} current={kid} path={base} />

      {toJustify.length > 0 && (
        <Link href={`${base}/vie-scolaire${q}`} className="mb-5 flex items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200 transition hover:bg-amber-100">
          <AlertTriangle size={18} aria-hidden className="shrink-0" />
          <span><strong>{toJustify.length} absence(s) à justifier.</strong> {canJustify ? "Indiquez le motif en ligne." : "Demandez à vos parents/tuteurs de la justifier."}</span>
        </Link>
      )}

      {!!docs?.length && (
        <Link href={`${base}/documents${q}`} className="mb-5 flex items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200 transition hover:bg-amber-100">
          <FolderOpen size={18} aria-hidden className="shrink-0" />
          <span><strong>{docs.length} document(s) à fournir.</strong> {(docs as { label: string }[]).map((d) => d.label).join(", ")}</span>
        </Link>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <Widget title={`Emploi du temps · ${WEEKDAYS[showDay]}`} href={`${base}/emploi-du-temps${q}`}>
          <DaySlots slots={slots.filter((s) => s.weekday === showDay)} />
        </Widget>

        <Widget title="Dernières notes" href={`${base}/notes${q}`}>
          {general !== null && (
            <p className="mb-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">Moyenne générale : <strong className={"tabular-nums " + avgTone(general)}>{fmtNum(general)}</strong><span className="text-slate-400">/20</span></p>
          )}
          <LatestGrades evals={g.evals} grades={g.grades} />
        </Widget>

        <Widget title="Travail à faire" href={`${base}/travail-a-distance`}>
          {!workRows.length ? <p className="text-sm text-slate-500">Rien à rendre pour les prochains jours.</p> : (
            <ul className="space-y-2">
              {workRows.map((w) => (
                <li key={w.id} className="rounded-xl bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200/70">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium text-navy">{w.subjects?.name}</p>
                    {done.has(w.id) ? <Badge tone="green">Rendu</Badge> : <Badge tone="sky">À faire</Badge>}
                  </div>
                  <p className="truncate text-slate-600">{w.title}</p>
                  <p className="text-xs text-slate-500">Pour le {fmtShort(w.due_at!)}</p>
                </li>
              ))}
            </ul>
          )}
        </Widget>

        <Widget title="Vie scolaire" href={`${base}/vie-scolaire${q}`}>
          {!att.length ? <p className="flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 size={16} aria-hidden />Aucune absence ni aucun retard.</p> : (
            <ul className="divide-y divide-slate-100">
              {att.slice(0, 5).map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <span><span className="font-medium text-navy">{ATT_KIND[a.kind]}</span> <span className="text-slate-500">· {fmtDay(a.day)}{a.kind === "retard" && a.minutes ? ` · ${a.minutes} min` : ""}</span></span>
                  {a.justified ? <Badge tone="green">Justifié{a.kind === "absence" ? "e" : ""}</Badge> : a.family_reason ? <Badge tone="amber">Motif envoyé</Badge> : a.kind === "retard" ? <Badge tone="amber">Non justifié</Badge> : <Badge tone="red">À justifier</Badge>}
                </li>
              ))}
            </ul>
          )}
        </Widget>

        <Widget title="Cours en ligne" href={`${base}/cours-en-ligne`}>
          {!live.length ? <p className="text-sm text-slate-500">Aucun cours en ligne prévu.</p> : (
            <ul className="space-y-2">
              {live.map((s) => (
                <li key={s.id} className="flex items-center gap-3 text-sm">
                  <Video size={18} aria-hidden className="shrink-0 text-electric" />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-navy">{s.subjects?.name} · {s.title}</p>
                    <p className="text-xs text-slate-500">{fmtShort(s.starts_at)}{sessionState(s) === "en_cours" ? " · en cours" : ""}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Widget>

        <Widget title="Agenda" href={`${base}/informations${q}`}>
          {!events.length ? <p className="text-sm text-slate-500">Aucun événement à venir.</p> : (
            <ul className="divide-y divide-slate-100">{events.slice(0, 3).map((e) => <EventItem key={e.id} e={e} />)}</ul>
          )}
        </Widget>

        <Widget title="Informations de l'établissement" href={`${base}/informations${q}`} className="lg:col-span-3">
          {!infos.length ? <p className="text-sm text-slate-500">Aucune information publiée.</p> : (
            <ul className="grid gap-3 md:grid-cols-2">
              {infos.map((i) => (
                <li key={i.id} className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200/70">
                  <p className="font-semibold text-navy">{i.title}</p>
                  <p className="text-xs text-slate-500">{fmtDateTime(i.published_at)}{i.classes ? ` · ${i.classes.name}` : ""}</p>
                  <p className="mt-1 line-clamp-3 text-sm text-slate-700">{i.body}</p>
                </li>
              ))}
            </ul>
          )}
        </Widget>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ Notes
export async function FamilyNotes({ role, searchParams }: Props) {
  const sp = await searchParams;
  const { supabase, kids, kid, base, periodType } = await familyContext(role, sp.enfant);
  const nPeriods = periodType === "trimestre" ? 3 : 2;
  const p = Number(one(sp.periode));
  const period = p >= 1 && p <= nPeriods ? p : undefined;
  const view = one(sp.vue) === "moyennes" ? "moyennes" : "notes";
  if (!kid?.classId) return (<><PageHeader title="Notes" /><NoKid role={role} /></>);
  const g = await loadGrades(supabase, kid, period);
  const avg = averages(g.evals, g.grades, g.stats, g.coefs);
  const link = (over: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    if (kids.length > 1) params.set("enfant", kid.id);
    const all = { periode: period ? String(period) : undefined, vue: view === "moyennes" ? "moyennes" : undefined, ...over };
    for (const [k, v] of Object.entries(all)) if (v) params.set(k, v);
    const s = params.toString();
    return `${base}/notes${s ? `?${s}` : ""}`;
  };
  const tab = (on: boolean) => "rounded-full px-3.5 py-1.5 text-sm font-medium transition " + (on ? "bg-navy text-white" : "bg-white text-navy ring-1 ring-slate-200 hover:bg-sky-50");
  return (
    <>
      <PageHeader title="Notes" subtitle={`${kidName(kid)} · ${kid.className}`} />
      <KidSwitcher kids={kids} current={kid} path={`${base}/notes`} />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Link href={link({ vue: undefined })} className={tab(view === "notes")}>Détail des notes</Link>
        <Link href={link({ vue: "moyennes" })} className={tab(view === "moyennes")}>Moyennes</Link>
        <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden />
        <Link href={link({ periode: undefined })} className={tab(!period)}>Toute l&apos;année</Link>
        {Array.from({ length: nPeriods }, (_, i) => i + 1).map((n) => (
          <Link key={n} href={link({ periode: String(n) })} className={tab(period === n)}>{PERIOD_LABEL(periodType, n)}</Link>
        ))}
      </div>
      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <div className="card"><p className="text-sm text-slate-500">Moyenne générale</p><p className={"mt-1 text-3xl font-bold tabular-nums " + avgTone(avg.general)}>{fmtNum(avg.general)}<span className="text-base font-normal text-slate-400">/20</span></p></div>
        <div className="card"><p className="text-sm text-slate-500">Moyenne de la classe</p><p className="mt-1 text-3xl font-bold tabular-nums text-slate-600">{fmtNum(avg.classGeneral)}<span className="text-base font-normal text-slate-400">/20</span></p></div>
        <div className="card"><p className="text-sm text-slate-500">Évaluations notées</p><p className="mt-1 text-3xl font-bold tabular-nums text-navy">{g.grades.filter((x) => x.status === "note").length}</p></div>
      </div>
      {view === "moyennes"
        ? <section className="card"><AveragesTable {...avg} /><p className="mt-3 text-xs text-slate-500">Moyennes sur 20, pondérées par les coefficients. Les absences, dispenses et travaux non rendus ne comptent pas.</p></section>
        : <GradesBySubject evals={g.evals} grades={g.grades} stats={g.stats} />}
    </>
  );
}

// ------------------------------------------------------------------ Emploi du temps
export async function FamilyTimetable({ role, searchParams }: Props) {
  const sp = await searchParams;
  const { supabase, kids, kid, base } = await familyContext(role, sp.enfant);
  if (!kid?.classId) return (<><PageHeader title="Emploi du temps" /><NoKid role={role} /></>);
  const slots = await loadTimetable(supabase, kid.classId);
  return (
    <>
      <PageHeader title="Emploi du temps" subtitle={`${kidName(kid)} · ${kid.className} · semaine type`} />
      <KidSwitcher kids={kids} current={kid} path={`${base}/emploi-du-temps`} />
      <WeekGrid slots={slots} />
    </>
  );
}

// ------------------------------------------------------------------ Vie scolaire
export async function FamilyAttendance({ role, searchParams }: Props) {
  const sp = await searchParams;
  const { supabase, kids, kid, base, active } = await familyContext(role, sp.enfant);
  // Après le bac, l'étudiant justifie lui-même (justify_attendance l'accepte, my_family_student_ids)
  const canJustify = role === "parent" || isAdultSchool(active.school_type);
  if (!kid) return (<><PageHeader title="Vie scolaire" /><NoKid role={role} /></>);
  const rows = await loadAttendance(supabase, kid.id);
  const abs = rows.filter((r) => r.kind === "absence"), late = rows.filter((r) => r.kind === "retard");
  const hours = abs.reduce((t, a) => t + (a.starts && a.ends ? (Date.parse(`2000-01-01T${a.ends}`) - Date.parse(`2000-01-01T${a.starts}`)) / 36e5 : 0), 0);
  return (
    <>
      <PageHeader title="Vie scolaire" subtitle={`${kidName(kid)} · absences et retards`} />
      <KidSwitcher kids={kids} current={kid} path={`${base}/vie-scolaire`} />
      <div className="mb-5 grid gap-4 sm:grid-cols-4">
        <div className="card"><p className="text-sm text-slate-500">Absences</p><p className="mt-1 text-3xl font-bold text-navy tabular-nums">{abs.length}</p><p className="text-xs text-slate-400">{fmtNum(hours, 1)} h de cours manquées</p></div>
        <div className="card"><p className="text-sm text-slate-500">Non justifiées</p><p className="mt-1 text-3xl font-bold text-red-700 tabular-nums">{abs.filter((a) => !a.justified).length}</p></div>
        <div className="card"><p className="text-sm text-slate-500">Retards</p><p className="mt-1 text-3xl font-bold text-navy tabular-nums">{late.length}</p></div>
        <div className="card"><p className="text-sm text-slate-500">Minutes de retard</p><p className="mt-1 text-3xl font-bold text-navy tabular-nums">{late.reduce((t, r) => t + (r.minutes ?? 0), 0)}</p></div>
      </div>
      {!rows.length ? <Empty>Aucune absence ni aucun retard enregistré. Bravo !</Empty> : (
        <ul className="space-y-3">
          {rows.map((a) => (
            <li key={a.id} className="card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Clock3 size={18} aria-hidden className={"mt-0.5 shrink-0 " + (a.kind === "absence" ? "text-red-600" : "text-amber-600")} />
                  <div className="text-sm">
                    <p className="font-semibold text-navy">{ATT_KIND[a.kind]} · {fmtDay(a.day)}</p>
                    <p className="text-slate-500">
                      {a.kind === "retard" ? `${a.minutes ?? "?"} min de retard${a.starts ? ` au cours de ${hhmm(a.starts)}` : ""}` : a.starts ? `de ${hhmm(a.starts)} à ${hhmm(a.ends)}` : "Journée"}
                    </p>
                    {a.reason && <p className="mt-1 text-slate-600">Motif retenu : {a.reason}</p>}
                    {a.family_reason && <p className="mt-1 text-slate-600">{adapt("Motif transmis par la famille", active.school_type)} : {a.family_reason}</p>}
                  </div>
                </div>
                {a.justified ? <Badge tone="green">Justifiée</Badge> : a.family_reason ? <Badge tone="amber">En attente de validation</Badge> : <Badge tone="red">{a.kind === "absence" ? "À justifier" : "Non justifié"}</Badge>}
              </div>
              {canJustify && !a.justified && !a.family_reason && (
                <Form action={justifyAbsence} className="mt-3 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={a.id} />
                  <Field name="reason" label="Motif" placeholder="ex. Rendez-vous médical, certificat remis au secrétariat" className="min-w-64 flex-1" />
                  <Submit className="btn-primary btn-sm">Envoyer le motif</Submit>
                </Form>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// ------------------------------------------------------------------ Informations et agenda
export async function FamilyInfos({ role, searchParams }: Props) {
  const sp = await searchParams;
  const { supabase, schoolId } = await familyContext(role, sp.enfant);
  const [infos, events] = await Promise.all([loadInfos(supabase, schoolId, 50), loadEvents(supabase, schoolId, `${todayDakar()}T00:00:00Z`, 50)]);
  return (
    <>
      <PageHeader title="Informations et agenda" subtitle="Annonces de l'établissement et événements à venir." />
      <div className="grid gap-5 lg:grid-cols-5">
        <section className="lg:col-span-3">
          <h2 className="mb-3 font-semibold text-navy">Informations</h2>
          {!infos.length ? <Empty>Aucune information publiée.</Empty> : (
            <ul className="space-y-3">
              {infos.map((i) => (
                <li key={i.id} className="card">
                  <p className="font-semibold text-navy">{i.title}</p>
                  <p className="text-xs text-slate-500">{fmtDateTime(i.published_at)}{i.classes ? ` · ${i.classes.name}` : ""}</p>
                  <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{i.body}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="lg:col-span-2">
          <h2 className="mb-3 font-semibold text-navy">Agenda</h2>
          <div className="card">
            {!events.length ? <p className="text-sm text-slate-500">Aucun événement à venir.</p> : <ul className="divide-y divide-slate-100">{events.map((e) => <EventItem key={e.id} e={e} />)}</ul>}
          </div>
        </section>
      </div>
    </>
  );
}
