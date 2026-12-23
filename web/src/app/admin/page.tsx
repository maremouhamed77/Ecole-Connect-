import { hello, lastNameOf } from "@/lib/civilite";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { PageHeader, Stat } from "@/components/ui";
import { AttendanceDashboard, FeesDashboard } from "@/components/staff-dashboard";
import { requireRole } from "@/lib/auth";
import { ALL_STAFF } from "@/lib/staff";
import { adapt, isAdultSchool } from "@/lib/terms";
import { describeLog } from "@/lib/audit";
import { fmtDate, fmtDateTime } from "@/lib/format";

export const metadata = { title: "Tableau de bord" };

export default async function AdminDashboard() {
  const ctx = await requireRole("admin", ALL_STAFF);
  if (ctx.active.staff_role === "surveillant") return <AttendanceDashboard ctx={ctx} />;
  if (ctx.active.staff_role === "comptable") return <FeesDashboard ctx={ctx} />;
  const { supabase, schoolId, active, user, profile } = ctx;
  const t = (x: string) => adapt(x, active?.school_type);
  const c = (t: string, f?: (q: any) => any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    let q = supabase.from(t).select("*", { count: "exact", head: true }).eq("school_id", schoolId);
    if (f) q = f(q);
    return q.then((r: { count: number | null }) => r.count ?? 0);
  };
  const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const [students, teachers, classes, parents, school, year, classList, logs, absences, lates, toCheck, sessions] = await Promise.all([
    c("students", (q) => q.eq("status", "actif")),
    c("teachers", (q) => q.eq("status", "actif")),
    c("classes", (q) => q.eq("archived", false)),
    c("parents"),
    supabase.from("schools").select("name, status, trial_ends_on, subscription_ends_on, onboarding_done, onboarding_step").eq("id", schoolId).single().then((r) => r.data),
    supabase.from("academic_years").select("label").eq("school_id", schoolId).eq("is_current", true).maybeSingle().then((r) => r.data),
    supabase.from("class_overview").select("id, name, student_count, capacity, sort_order").eq("school_id", schoolId).eq("archived", false).order("sort_order").order("name").then((r) => r.data ?? []),
    supabase.from("audit_logs").select("*").eq("school_id", schoolId).order("created_at", { ascending: false }).limit(8).then((r) => r.data ?? []),
    c("attendance", (q) => q.eq("kind", "absence").gte("day", since)),
    c("attendance", (q) => q.eq("kind", "retard").gte("day", since)),
    c("attendance", (q) => q.eq("justified", false).not("family_reason", "is", null)),
    c("online_sessions", (q) => q.gte("starts_at", new Date(Date.now() - 2 * 3600e3).toISOString())),
  ]);
  const unassigned = students - classList.reduce((a, x) => a + Number(x.student_count), 0);
  const maxCount = Math.max(1, ...classList.map((x) => Number(x.student_count)));
  const alerts: { tone: "amber" | "red" | "sky"; text: string; href?: string }[] = [];
  if (school?.status === "expire") alerts.push({ tone: "red", text: "Votre abonnement est arrivé à échéance. Contactez ÉcoleConnect pour le renouveler.", href: "/admin/abonnement" });
  if (school?.status === "essai") alerts.push({ tone: "amber", text: `Période d'essai jusqu'au ${fmtDate(school.trial_ends_on)}.` });
  if (!year) alerts.push({ tone: "red", text: "Aucune année scolaire en cours n'est définie.", href: "/admin/parametres" });
  if (unassigned > 0) alerts.push({ tone: "amber", text: t(`${unassigned} élève(s) actif(s) sans classe pour l'année en cours.`), href: "/admin/eleves?classe=aucune" });

  return (
    <>
      <PageHeader title={hello((profile as { civility?: string | null })?.civility, lastNameOf(profile?.full_name || String(user.user_metadata?.full_name ?? "")))} subtitle={`${active.school_name} · Année scolaire ${year?.label ?? "non définie"}`}
        actions={<><Link href="/admin/eleves/nouveau" className="btn-primary">{t("+ Ajouter un élève")}</Link></>} />
      {school && !school.onboarding_done && (
        <Link href="/admin/configuration" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#16244F] to-[#3B0A14] p-5 text-white shadow-lg ring-1 ring-white/10">
          <span><strong>Bienvenue sur ÉcoleConnect !</strong> Terminez la configuration de votre établissement (étape {school.onboarding_step} sur 10).</span>
          <span className="btn-accent">Continuer la configuration →</span>
        </Link>
      )}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label={t("Élèves actifs")} value={students} href="/admin/eleves" />
        <Stat label="Enseignants" value={teachers} href="/admin/enseignants" tone="sky" />
        <Stat label="Classes" value={classes} href="/admin/classes" />
        {!isAdultSchool(active.school_type) && <Stat label="Parents enregistrés" value={parents} href="/admin/parents" tone="sky" />}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat label="Absences (30 jours)" value={absences} hint={toCheck ? `${toCheck} justificatif(s) à valider` : "Tout est à jour"} href="/admin/absences" tone="accent" />
        <Stat label="Retards (30 jours)" value={lates} href="/admin/absences" />
        <Stat label="Cours en ligne à venir" value={sessions} href="/admin/cours-en-ligne" tone="sky" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <h2 className="font-semibold text-navy">Effectifs par classe</h2>
          <div className="mt-4 space-y-2">
            {classList.map((cl) => (
              <Link key={cl.id} href={`/admin/classes/${cl.id}`} className="flex items-center gap-3 text-sm hover:opacity-80">
                <span className="w-24 shrink-0 truncate font-medium">{cl.name}</span>
                <span className="h-3 flex-1 overflow-hidden rounded-full bg-sky-100">
                  <span className="block h-full rounded-full bg-navy-600" style={{ width: `${(Number(cl.student_count) / maxCount) * 100}%` }} />
                </span>
                <span className="w-16 text-right tabular-nums text-slate-600">{cl.student_count}{cl.capacity ? `/${cl.capacity}` : ""}</span>
              </Link>
            ))}
            {!classList.length && <p className="text-sm text-slate-500">Aucune classe. <Link className="link" href="/admin/classes">Créer une classe</Link></p>}
          </div>
        </section>
        <section className="card">
          <h2 className="font-semibold text-navy">Notifications importantes</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {alerts.map((a, i) => (
              <li key={i} className="flex items-start gap-2">
                <AlertTriangle size={16} aria-label="Alerte" className={"mt-0.5 shrink-0 " + (a.tone === "red" ? "text-red-600" : "text-amber-600")} />
                {a.href ? <Link href={a.href} className="link">{a.text}</Link> : <span>{a.text}</span>}
              </li>
            ))}
            {!alerts.length && <li className="text-slate-500">Rien à signaler.</li>}
          </ul>
        </section>
      </div>

      <section className="card mt-6">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-navy">Dernières activités</h2>
          <Link href="/admin/journal" className="link text-sm">Tout voir</Link>
        </div>
        <ul className="mt-3 divide-y divide-slate-100 text-sm">
          {logs.map((l) => {
            const d = describeLog(l);
            return (
              <li key={l.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span><span className="font-medium">{d.what}</span> {d.label && <>— {d.label}</>}</span>
                <span className="text-xs text-slate-400">{fmtDateTime(l.created_at)}</span>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
