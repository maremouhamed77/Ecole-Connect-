import Link from "next/link";
import { remindFamilies } from "@/app/actions/dossiers";
import { MarkButton, RemindButtons } from "@/components/dossiers";
import { Field, Form, Submit } from "@/components/form";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { todayDakar } from "@/lib/distance";
import { CHANNEL_LABEL, loadDossiers } from "@/lib/dossiers";
import { fmtDate } from "@/lib/format";
import { classOptions, currentYear } from "@/lib/school";
import { adapt, isAdultSchool } from "@/lib/terms";

export const metadata = { title: "Dossiers incomplets" };
const PAGE = 20;

export default async function Dossiers({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, schoolId, active } = await requireRole("admin");
  const t = (x: string) => adapt(x, active.school_type), adult = isAdultSchool(active.school_type);
  const title = "Dossiers incomplets";
  const year = await currentYear(supabase, schoolId);
  if (!year) return (<><PageHeader title={title} /><Empty>Définissez d&apos;abord l&apos;année scolaire en cours. <Link href="/admin/classes" className="link">Préparer mon établissement</Link></Empty></>);
  const [{ data: req }, classes] = await Promise.all([
    supabase.from("required_documents").select("id, label").eq("school_id", schoolId).eq("active", true).order("position").order("label"),
    classOptions(supabase, schoolId, year.id),
  ]);
  if (!req?.length) return (
    <><PageHeader title={title} />
      <div className="card max-w-2xl space-y-3 text-sm text-slate-700">
        <p>{t("Choisissez d'abord les pièces que votre établissement demande : extrait de naissance, photos, certificat…")}</p>
        <p>{adult ? "Cette page montrera ensuite ce qui manque à chaque étudiant, et vous pourrez le relancer en un clic." : "Cette page montrera ensuite ce qui manque à chaque élève, et vous pourrez relancer ses parents/tuteurs en un clic."}</p>
        <Link href="/admin/dossiers/pieces" className="btn-primary">Choisir les pièces demandées</Link>
      </div></>
  );

  const all = await loadDossiers(supabase, schoolId);
  const incomplete = all.filter((d) => d.missing_count > 0);
  const done = sp.etat === "complets", piece = req.find((r) => r.id === sp.piece)?.id, q = (sp.q ?? "").trim().toLowerCase();
  const rows = (done ? all.filter((d) => !d.missing_count) : incomplete).filter((d) => (!sp.classe || d.class_id === sp.classe)
    && (done || !piece || d.missing.some((m) => m.id === piece)) && (!q || `${d.first_name} ${d.last_name} ${d.first_name} ${d.matricule}`.toLowerCase().includes(q)));
  const reachable = rows.filter((d) => d.contacts.some((c) => c.account));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE)), page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const qs = (over: Record<string, string>) => "?" + new URLSearchParams({ ...(done ? { etat: "complets" } : {}), ...(sp.classe ? { classe: sp.classe } : {}), ...(piece ? { piece } : {}), ...(sp.q ? { q: sp.q } : {}), ...over });

  return (
    <>
      <PageHeader title={title} subtitle={adult ? "Les pièces qui manquent à chaque étudiant, et la relance." : "Les pièces qui manquent à chaque élève, et la relance de ses parents."}
        actions={<><Link href={`/admin/dossiers/pointage${sp.classe ? `?classe=${sp.classe}` : ""}`} className="btn-primary">Pointer une classe</Link><Link href="/admin/dossiers/pieces" className="btn-secondary">Pièces demandées</Link></>} />
      <nav aria-label="État des dossiers" className="mb-4 flex flex-wrap gap-2">
        {([["", "Incomplets", incomplete.length], ["complets", "Complets", all.length - incomplete.length]] as const).map(([k, l, n]) => (
          <Link key={l} href={k ? `?etat=${k}` : "?"} aria-current={(k === "complets") === done ? "page" : undefined}
            className={"rounded-full px-3.5 py-1.5 text-sm font-medium " + ((k === "complets") === done ? "bg-navy text-white" : "bg-white text-navy ring-1 ring-slate-200 hover:bg-sky-50")}>{l} ({n})</Link>
        ))}
      </nav>
      <form method="get" className="mb-5 flex flex-wrap items-end gap-3">
        {done && <input type="hidden" name="etat" value="complets" />}
        <div className="min-w-44 flex-1"><label htmlFor="q" className="label">Rechercher</label><input id="q" name="q" defaultValue={sp.q} className="input" placeholder="Nom, prénom ou numéro" /></div>
        <div><label htmlFor="classe" className="label">Classe</label>
          <select id="classe" name="classe" defaultValue={sp.classe ?? ""} className="input"><option value="">Toutes</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        {!done && <div className="min-w-0"><label htmlFor="piece" className="label">Pièce manquante</label>
          <select id="piece" name="piece" defaultValue={piece ?? ""} className="input"><option value="">Toutes</option>{req.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></div>}
        <button className="btn-secondary">Afficher</button>
      </form>

      {!done && reachable.length > 1 && (
        <section className="card mb-5">
          <h2 className="font-semibold text-navy">{adult ? `Relancer les ${reachable.length} étudiants de cette liste` : `Relancer les parents/tuteurs de ces ${reachable.length} élèves`}</h2>
          <p className="mt-1 text-sm text-slate-600">{adult ? "Chaque étudiant reçoit" : "Chaque parent/tuteur qui a un compte reçoit"} dans ses messages la liste exacte de ce qui manque. Ceux qui ont été relancés depuis moins de 7 jours ne reçoivent rien.
            {rows.length > reachable.length && ` ${rows.length - reachable.length} dossier(s) de la liste sans compte : relancez-les par WhatsApp, ou complétez leur fiche.`}</p>
          <Form action={remindFamilies} className="mt-3 flex flex-wrap items-end gap-3">
            <input type="hidden" name="students" value={reachable.map((d) => d.student_id).join(",")} />
            <Field name="deadline" label="À remettre avant le (facultatif)"><input id="f-deadline" name="deadline" type="date" min={todayDakar()} className="input" /></Field>
            <Submit>Envoyer les relances</Submit>
          </Form>
        </section>
      )}

      {!rows.length ? <Empty>{t(q || sp.classe || piece ? "Aucun dossier ne correspond." : done ? "Aucun dossier complet pour le moment." : all.length ? "Tous les dossiers sont complets." : "Aucun élève inscrit dans une classe cette année.")}</Empty> : (
        <ul className="space-y-4">
          {rows.slice((page - 1) * PAGE, page * PAGE).map((d) => (
            <li key={d.student_id} className="card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="font-semibold text-navy"><Link href={`/admin/eleves/${d.student_id}#pieces`} className="link">{d.last_name.toUpperCase()} {d.first_name}</Link>
                  <span className="text-sm font-normal text-slate-500"> · {d.class_name} · N° {d.matricule}</span></h2>
                {d.missing_count ? <Badge tone="amber">{d.missing_count} sur {d.required} manquante{d.missing_count > 1 ? "s" : ""}</Badge> : <Badge tone="green">Complet</Badge>}
              </div>
              {d.missing_count > 0 && <>
                <ul className="mt-3 space-y-2 text-sm">
                  {d.missing.map((m) => <li key={m.id} className="flex flex-wrap items-center justify-between gap-2"><span className="text-slate-700">{m.label}</span><MarkButton student={d.student_id} doc={m.id} to="recu" label={m.label}>Reçu</MarkButton></li>)}
                </ul>
                <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                  <p className="text-xs text-slate-500">{d.last_reminder ? `Dernière relance le ${fmtDate(d.last_reminder)} ${CHANNEL_LABEL[d.last_channel!]}${d.reminders > 1 ? ` (${d.reminders} au total)` : ""}` : "Jamais relancé"}</p>
                  <RemindButtons student={d.student_id} contacts={d.contacts} adult={adult} />
                </div>
              </>}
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
