import Link from "next/link";
import { saveFollowupRules } from "@/app/actions/administration";
import { AdviceList, FollowupForm, FollowupList, Reasons } from "@/components/followup";
import { Field, Form, Submit } from "@/components/form";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { advise, EXAMPLE, type SubjectRow } from "@/lib/conseils";
import { todayDakar } from "@/lib/distance";
import { classOptions, currentYear } from "@/lib/school";
import { DEFAULT_RULES, REASON_LABEL, stateOf, type Alert, type Followup, type Reason, type Rules, type State } from "@/lib/suivi";
import { adapt, isAdultSchool } from "@/lib/terms";

export const metadata = { title: "Élèves à suivre" };
const PAGE = 20;
const TABS: [State, string][] = [["a_voir", "À voir"], ["en_suivi", "Suivi en cours"], ["classe", "Classés"]];

export default async function Suivi({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, schoolId, active, user } = await requireRole("admin");
  const t = (x: string) => adapt(x, active.school_type), adult = isAdultSchool(active.school_type);
  const year = await currentYear(supabase, schoolId);
  const [{ data, error }, { data: rulesRow }, { data: school }, classes, { count: students }] = await Promise.all([
    supabase.rpc("student_alerts", { p_school: schoolId }),
    supabase.from("followup_rules").select("absence_days, lates, drop_points, low_average").eq("school_id", schoolId).maybeSingle(),
    supabase.from("schools").select("period_type").eq("id", schoolId).single(),
    classOptions(supabase, schoolId, year?.id),
    supabase.from("students").select("id", { count: "exact", head: true }).eq("school_id", schoolId).eq("status", "actif"),
  ]);
  if (error) throw new Error(error.message);
  const alerts = (data ?? []) as Alert[], rules = (rulesRow ?? DEFAULT_RULES) as Rules;
  const history = new Map<string, Followup[]>();
  for (let i = 0; i < alerts.length; i += 100) {
    const { data: fu } = await supabase.from("student_followups").select("id, student_id, action, note, advice, snooze_until, created_by, created_name, created_at")
      .in("student_id", alerts.slice(i, i + 100).map((a) => a.student_id)).order("created_at", { ascending: false });
    for (const f of (fu ?? []) as Followup[]) history.set(f.student_id, [...(history.get(f.student_id) ?? []), f]);
  }
  const today = todayDakar();
  const all = alerts.map((a) => ({ a, h: history.get(a.student_id) ?? [], state: stateOf(history.get(a.student_id)?.[0], today) }));
  const tab = TABS.some(([k]) => k === sp.etat) ? (sp.etat as State) : "a_voir";
  const reason = sp.raison && sp.raison in REASON_LABEL ? (sp.raison as Reason) : null;
  const rows = all.filter((x) => x.state === tab && (!sp.classe || x.a.class_id === sp.classe) && (!reason || x.a.reasons.includes(reason)));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE)), page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const shown = rows.slice((page - 1) * PAGE, page * PAGE);
  // Matières des élèves affichés seulement : c'est ce qui permet de conseiller un soutien précis
  const { data: subj } = shown.length && tab !== "classe" ? await supabase.rpc("student_subjects", { p_school: schoolId, p_students: shown.map((x) => x.a.student_id) }) : { data: [] };
  const subjects = (subj ?? []) as SubjectRow[];
  const example = (
    <div className="card">
      <p className="mb-2"><Badge tone="amber">Exemple, élève fictif</Badge></p>
      <h2 className="font-semibold text-navy">{EXAMPLE.alert.last_name.toUpperCase()} {EXAMPLE.alert.first_name}<span className="text-sm font-normal text-slate-500"> · {EXAMPLE.alert.class_name}</span></h2>
      <div className="mt-3"><Reasons a={EXAMPLE.alert} periodType={school?.period_type} /></div>
      <div className="mt-3"><AdviceList studentId="" example adult={adult} advice={advise({ ...EXAMPLE, history: [], rules: DEFAULT_RULES, today, adult })} /></div>
    </div>
  );
  const qs = (over: Record<string, string>) => "?" + new URLSearchParams({ etat: tab, ...(sp.classe ? { classe: sp.classe } : {}), ...(reason ? { raison: reason } : {}), ...over });

  return (
    <>
      <PageHeader title={t("Élèves à suivre")} subtitle={t("Les élèves dont les absences, les retards ou les notes demandent votre attention, avec la raison et les actions conseillées. Vous décidez de la suite. Seule l'administration voit cette page.")} />
      {!students ? (
        <div className="space-y-4">
          <section className="card">
            <h2 className="font-semibold text-navy">{t("Cette page se remplit toute seule")}</h2>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-700">
              <li><Link href="/admin/eleves" className="link">{t("Inscrivez vos élèves")}</Link>, un par un ou avec un fichier Excel.</li>
              <li>Les enseignants font l&apos;appel et saisissent les notes.</li>
              <li>{t("Dès qu'un élève a trop d'absences ou de retards, ou que ses notes baissent, il apparaît ici avec les actions conseillées.")}</li>
            </ol>
          </section>
          {example}
        </div>
      ) : <>
      <nav aria-label="État du suivi" className="mb-4 flex flex-wrap gap-2">
        {TABS.map(([k, l]) => (
          <Link key={k} href={qs({ etat: k })} aria-current={k === tab ? "page" : undefined}
            className={"rounded-full px-3.5 py-1.5 text-sm font-medium " + (k === tab ? "bg-navy text-white" : "bg-white text-navy ring-1 ring-slate-200 hover:bg-sky-50")}>
            {l} ({all.filter((x) => x.state === k).length})
          </Link>
        ))}
      </nav>
      <form method="get" className="mb-5 flex flex-wrap items-end gap-3">
        <input type="hidden" name="etat" value={tab} />
        <div><label htmlFor="classe" className="label">Classe</label>
          <select id="classe" name="classe" defaultValue={sp.classe ?? ""} className="input"><option value="">Toutes</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div><label htmlFor="raison" className="label">Raison</label>
          <select id="raison" name="raison" defaultValue={reason ?? ""} className="input"><option value="">Toutes</option>{Object.entries(REASON_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <button className="btn-secondary">Afficher</button>
      </form>

      {!rows.length ? <Empty>{t(tab === "a_voir" ? "Aucun élève à voir : personne ne dépasse les seuils ci-dessous, ou tout est déjà pris en charge." : tab === "en_suivi" ? "Aucun suivi en cours." : "Aucun élève classé.")}</Empty> : (
        <ul className="space-y-4">
          {shown.map(({ a, h }) => (
            <li key={a.student_id} className="card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="font-semibold text-navy"><Link href={`/admin/eleves/${a.student_id}`} className="link">{a.last_name.toUpperCase()} {a.first_name}</Link>
                  <span className="text-sm font-normal text-slate-500"> · {a.class_name} · N° {a.matricule}</span></h2>
                <Link href={`/admin/messages/nouveau?eleve=${a.student_id}`} className="btn-secondary btn-sm">{adult ? "Écrire à l'étudiant" : "Écrire à la famille"}</Link>
              </div>
              <div className="mt-3"><Reasons a={a} periodType={school?.period_type} /></div>
              {tab !== "classe" && <div className="mt-3"><AdviceList studentId={a.student_id} adult={adult} advice={advise({ alert: a, subjects: subjects.filter((x) => x.student_id === a.student_id), history: h, rules, today, adult })} /></div>}
              {h.length > 0 && <div className="mt-3 border-t border-slate-100 pt-1"><FollowupList list={h.slice(0, 3)} me={user.id} /></div>}
              <details className="mt-3">
                <summary className="btn-secondary btn-sm w-fit">Noter une action</summary>
                <div className="mt-3"><FollowupForm studentId={a.student_id} adult={adult} /></div>
              </details>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? <Link className="btn-secondary btn-sm" href={qs({ page: String(page - 1) })}>Précédent</Link> : <span />}
          <span className="text-slate-500">Page {page} sur {pages}</span>
          {page < pages ? <Link className="btn-secondary btn-sm" href={qs({ page: String(page + 1) })}>Suivant</Link> : <span />}
        </nav>
      )}

      {!alerts.length && <details className="mt-4"><summary className="btn-secondary btn-sm w-fit">Voir un exemple</summary><div className="mt-3">{example}</div></details>}
      </>}

      <details className="card mt-6">
        <summary className="cursor-pointer font-semibold text-navy">{t("À partir de quand un élève est signalé")}</summary>
        <Form action={saveFollowupRules} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field name="absence_days" label="Jours d'absence en 30 jours" type="number" defaultValue={rules.absence_days} />
          <Field name="lates" label="Retards en 30 jours" type="number" defaultValue={rules.lates} />
          <Field name="drop_points" label="Baisse de la moyenne (points)" defaultValue={String(Number(rules.drop_points)).replace(".", ",")} hint="45 derniers jours comparés à avant" />
          <Field name="low_average" label="Moyenne de la période sous" defaultValue={String(Number(rules.low_average)).replace(".", ",")} hint="Sur 20" />
          <div className="lg:col-span-4"><Submit>Enregistrer les seuils</Submit></div>
        </Form>
        <p className="mt-4 text-sm text-slate-600">{t("Une baisse ne compte que si l'élève baisse nettement plus que sa classe : une épreuve difficile pour tous ne signale personne. Il faut au moins trois notes. Le site signale, il ne décide rien.")}</p>
      </details>
      {!year && <p className="mt-4 text-sm"><Badge tone="amber">Attention</Badge> Aucune année scolaire en cours. <Link href="/admin/classes" className="link">Préparer mon établissement</Link></p>}
    </>
  );
}
