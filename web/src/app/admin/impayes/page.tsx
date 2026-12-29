import Link from "next/link";
import { remindLateFees } from "@/app/actions/finances";
import { RemindButtons } from "@/components/dossiers";
import { Field, Form, Submit } from "@/components/form";
import { Badge, Empty, PageHeader, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { todayDakar } from "@/lib/distance";
import { CHANNEL_LABEL } from "@/lib/dossiers";
import { loadLateFees } from "@/lib/finances";
import { fmtDate, fmtXof } from "@/lib/format";
import { classOptions, currentYear } from "@/lib/school";
import { canOpen, FEES_STAFF } from "@/lib/staff";
import { adapt, isAdultSchool } from "@/lib/terms";

export const metadata = { title: "Impayés à relancer" };
const PAGE = 20;

export default async function LateFees({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, schoolId, active } = await requireRole("admin", FEES_STAFF);
  const t = (x: string) => adapt(x, active.school_type), adult = isAdultSchool(active.school_type);
  const title = "Impayés à relancer";
  const year = await currentYear(supabase, schoolId);
  if (!year) return (<><PageHeader title={title} /><Empty>Définissez d&apos;abord l&apos;année scolaire en cours. {canOpen("/admin/classes", active.staff_role!) && <Link href="/admin/classes" className="link">Préparer mon établissement</Link>}</Empty></>);
  const [all, classes, { count: fees }] = await Promise.all([
    loadLateFees(supabase, schoolId), classOptions(supabase, schoolId, year.id),
    supabase.from("fee_items").select("id", { count: "exact", head: true }).eq("school_id", schoolId).eq("academic_year_id", year.id),
  ]);
  if (!fees && !all.length) return (
    <><PageHeader title={title} />
      <div className="card max-w-2xl space-y-3 text-sm text-slate-700">
        <p>Indiquez d&apos;abord ce que les familles doivent payer et à quelle date : inscription, mensualités…</p>
        <p>{t("Cette page montrera ensuite chaque élève en retard, et vous pourrez relancer en un clic.")}</p>
        <Link href="/admin/finances/frais" className="btn-primary">Définir les frais</Link>
      </div></>
  );

  const q = (sp.q ?? "").trim().toLowerCase(), never = sp.relance === "jamais";
  const rows = all.filter((d) => (!sp.classe || d.class_id === sp.classe) && (!never || !d.reminders)
    && (!q || `${d.first_name} ${d.last_name} ${d.first_name} ${d.matricule}`.toLowerCase().includes(q)));
  const reachable = rows.filter((d) => d.contacts.some((c) => c.account));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE)), page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const qs = (over: Record<string, string>) => "?" + new URLSearchParams({ ...(sp.classe ? { classe: sp.classe } : {}), ...(never ? { relance: "jamais" } : {}), ...(sp.q ? { q: sp.q } : {}), ...over });

  return (
    <>
      <PageHeader title={title} subtitle={adult ? "Les étudiants en retard de paiement, du plus gros montant au plus petit." : "Les élèves en retard de paiement, du plus gros montant au plus petit."}
        actions={<Link href="/admin/finances" className="btn-secondary">Finances</Link>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="En retard à ce jour" value={fmtXof(all.reduce((n, d) => n + Number(d.late), 0))} tone="accent" />
        <Stat label={t("Élèves en retard")} value={all.length} href="/admin/impayes" />
        <Stat label="Jamais relancés" value={all.filter((d) => !d.reminders).length} href="?relance=jamais" hint="Voir la liste" tone="sky" />
      </div>
      <form method="get" className="mb-5 flex flex-wrap items-end gap-3">
        <div className="min-w-44 flex-1"><label htmlFor="q" className="label">Rechercher</label><input id="q" name="q" defaultValue={sp.q} className="input" placeholder="Nom, prénom ou numéro" /></div>
        <div><label htmlFor="classe" className="label">Classe</label>
          <select id="classe" name="classe" defaultValue={sp.classe ?? ""} className="input"><option value="">Toutes</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <label className="flex items-center gap-2 pb-2.5 text-sm"><input type="checkbox" name="relance" value="jamais" defaultChecked={never} className="h-4 w-4" /> Jamais relancés</label>
        <button className="btn-secondary">Afficher</button>
      </form>

      {reachable.length > 1 && (
        <section className="card mb-5">
          <h2 className="font-semibold text-navy">{adult ? `Relancer les ${reachable.length} étudiants de cette liste` : `Relancer les parents/tuteurs de ces ${reachable.length} élèves`}</h2>
          <p className="mt-1 text-sm text-slate-600">{adult ? "Chaque étudiant reçoit" : "Chaque parent/tuteur qui a un compte reçoit"} dans ses messages le montant et le détail des échéances. Ceux qui ont été relancés depuis moins de 7 jours ne reçoivent rien.
            {rows.length > reachable.length && ` ${rows.length - reachable.length} ${adult ? "étudiant(s)" : "élève(s)"} de la liste sans compte à prévenir : relancez par WhatsApp, ou complétez la fiche.`}</p>
          <Form action={remindLateFees} className="mt-3 flex flex-wrap items-end gap-3">
            <input type="hidden" name="students" value={reachable.map((d) => d.student_id).join(",")} />
            <Field name="deadline" label="À payer avant le (facultatif)"><input id="f-deadline" name="deadline" type="date" min={todayDakar()} className="input" /></Field>
            <Submit>Envoyer les relances</Submit>
          </Form>
        </section>
      )}

      {!rows.length ? <Empty>{t(all.length ? "Aucun élève ne correspond." : "Aucun paiement en retard. Tout est à jour.")}</Empty> : (
        <ul className="space-y-4">
          {rows.slice((page - 1) * PAGE, page * PAGE).map((d) => (
            <li key={d.student_id} className="card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="font-semibold text-navy"><Link href={`/admin/finances/${d.student_id}`} className="link">{d.last_name.toUpperCase()} {d.first_name}</Link>
                  <span className="text-sm font-normal text-slate-500"> · {d.class_name} · N° {d.matricule}</span></h2>
                <Badge tone="red">{fmtXof(Number(d.late))}</Badge>
              </div>
              <ul className="mt-3 space-y-1 text-sm text-slate-700">
                {d.lines.map((l, i) => <li key={i} className="flex flex-wrap justify-between gap-x-4"><span>{l.label}{l.due_on && <span className="text-slate-500"> · échéance du {fmtDate(l.due_on)}</span>}</span><span className="tabular-nums">{fmtXof(l.left)}</span></li>)}
              </ul>
              <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                <p className="text-xs text-slate-500">{d.last_reminder ? `Dernière relance le ${fmtDate(d.last_reminder)} ${CHANNEL_LABEL[d.last_channel!]}${d.reminders > 1 ? ` (${d.reminders} au total)` : ""}` : "Jamais relancé"}</p>
                <div className="flex flex-wrap items-start gap-2">
                  <RemindButtons student={d.student_id} contacts={d.contacts} adult={adult} action={remindLateFees} whatsapp="/admin/impayes/whatsapp" />
                  <Link href={`/admin/finances/${d.student_id}`} className="btn-secondary btn-sm">Noter un paiement</Link>
                </div>
              </div>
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
    </>
  );
}
