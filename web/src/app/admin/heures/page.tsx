import Link from "next/link";
import { addClosure, deleteClosure } from "@/app/actions/administration";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { MonthNav } from "@/components/month-nav";
import { Badge, Empty, PageHeader, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { todayDakar } from "@/lib/distance";
import { fmtDate, fmtXof } from "@/lib/format";
import { hours, monthLabel, monthOf } from "@/lib/heures";
import { loadVacataires } from "./data";

export const metadata = { title: "Heures des vacataires" };

export default async function Hours({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, schoolId } = await requireRole("admin");
  const today = todayDakar(), month = monthOf(sp.mois, today);
  const [rows, { data: closures }] = await Promise.all([
    loadVacataires(supabase, schoolId, month),
    supabase.from("school_closures").select("id, label, starts_on, ends_on").eq("school_id", schoolId).order("starts_on", { ascending: false }).limit(20),
  ]);
  const sum = (f: (t: (typeof rows)[number]["totals"]) => number) => rows.reduce((a, r) => a + f(r.totals), 0);
  const check = sum((t) => t.to_check), noRate = rows.filter((r) => !r.totals.rate).length;

  return (
    <>
      <PageHeader title="Heures des vacataires" subtitle="Les heures prévues viennent de l'emploi du temps, les heures faites de l'appel en classe. Vous vérifiez le reste, puis validez l'état du mois."
        actions={rows.length > 0 && <><a href={`/admin/heures/pdf?mois=${month}`} target="_blank" className="btn-primary">États du mois (PDF)</a><a download href={`/admin/heures/export?mois=${month}`} className="btn-secondary">Exporter (Excel)</a></>} />
      <MonthNav month={month} max={today.slice(0, 7)} />
      {!rows.length ? (
        <Empty>Aucun enseignant n&apos;est noté comme vacataire. Ouvrez la fiche d&apos;un <Link href="/admin/enseignants" className="link">enseignant</Link>, choisissez le contrat « Vacataire » et indiquez son taux horaire.</Empty>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <Stat label="Heures faites" value={hours(sum((t) => Number(t.done)))} hint={`sur ${hours(sum((t) => Number(t.planned)))} prévues en ${monthLabel(month)}`} />
            <Stat label="Cours à vérifier" value={check} tone={check ? "accent" : "navy"} hint={check ? "Aucun appel, ou appel à confirmer" : "Tout est vérifié"} />
            <Stat label="Montant brut" value={fmtXof(sum((t) => Number(t.amount ?? 0)))} hint={noRate ? `${noRate} taux horaire(s) à renseigner` : "Avant retenues"} />
          </div>
          <div className="card overflow-x-auto p-0">
            <table className="table">
              <thead><tr><th>Enseignant</th><th className="text-right">Prévu</th><th className="text-right">Fait</th><th className="hidden text-right sm:table-cell">Non fait</th><th className="text-right">Montant brut</th><th>État du mois</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.teacher_id}>
                    <td><Link href={`/admin/heures/${r.teacher_id}?mois=${month}`} className="link">{r.last_name.toUpperCase()} {r.first_name}</Link></td>
                    <td className="text-right whitespace-nowrap tabular-nums">{hours(r.totals.planned)}</td>
                    <td className="text-right font-semibold whitespace-nowrap tabular-nums">{hours(r.totals.done)}</td>
                    <td className="hidden text-right whitespace-nowrap tabular-nums sm:table-cell">{hours(r.totals.missed)}</td>
                    <td className="text-right whitespace-nowrap tabular-nums">{r.totals.amount !== null ? fmtXof(Number(r.totals.amount)) : <Link href={`/admin/enseignants/${r.teacher_id}`} className="link">Taux à renseigner</Link>}</td>
                    <td>{r.validated_at ? <Badge tone="green">Validé le {fmtDate(r.validated_at)}</Badge> : r.totals.to_check ? <Badge tone="amber">{r.totals.to_check} à vérifier</Badge> : r.totals.to_come ? <Badge tone="sky">Mois en cours</Badge> : <Badge>À valider</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <details className="card mt-6" open={rows.length > 0}>
        <summary className="cursor-pointer font-semibold text-navy">Jours sans cours ({closures?.length ?? 0})</summary>
        <p className="mt-2 text-sm text-slate-600">Vacances, fêtes, examens : ces jours ne comptent pas dans les heures prévues.</p>
        <ul className="mt-3 divide-y divide-slate-100 text-sm">
          {(closures ?? []).map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span><strong className="font-semibold text-navy">{c.label}</strong> · {c.starts_on === c.ends_on ? fmtDate(c.starts_on) : `du ${fmtDate(c.starts_on)} au ${fmtDate(c.ends_on)}`}</span>
              <ConfirmAction action={deleteClosure} label="Retirer" hidden={{ id: c.id }} />
            </li>
          ))}
        </ul>
        <Form action={addClosure} className="mt-3 grid gap-3 sm:grid-cols-4" resetOnSuccess>
          <Field name="label" label="Nom" required placeholder="ex. Congés de Noël" className="sm:col-span-2" />
          <Field name="starts_on" label="Du" type="date" required /><Field name="ends_on" label="Au" type="date" hint="Vide : un seul jour" />
          <div><Submit className="btn-secondary">Ajouter</Submit></div>
        </Form>
      </details>
    </>
  );
}
