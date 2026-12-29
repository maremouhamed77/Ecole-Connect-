import Link from "next/link";
import { notFound } from "next/navigation";
import { addAdjustment, cancelPayment, deleteAdjustment, recordPayment, remindLateFees } from "@/app/actions/finances";
import { RemindButtons } from "@/components/dossiers";
import { BalanceCards, PaymentList, ScheduleTable } from "@/components/fee-tables";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { FEES_STAFF } from "@/lib/staff";
import { todayDakar } from "@/lib/distance";
import { CHANNEL_LABEL, type Channel } from "@/lib/dossiers";
import { loadStudentFees, type LateFee } from "@/lib/finances";
import { fmtDate, fmtXof } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/labels";
import { isAdultSchool } from "@/lib/terms";

export const metadata = { title: "Frais de l'élève" };

export default async function StudentFees({ params }: { params: Promise<{ eleve: string }> }) {
  const { eleve } = await params;
  const { supabase, schoolId, active } = await requireRole("admin", FEES_STAFF);
  const { data: s } = await supabase.from("students").select("id, first_name, last_name, matricule").eq("id", eleve).eq("school_id", schoolId).maybeSingle();
  if (!s) notFound();
  const [fees, { data: lf }, { data: rem }] = await Promise.all([
    loadStudentFees(supabase, schoolId, s.id),
    supabase.rpc("late_fee_overview", { p_school: schoolId, p_student: s.id }).maybeSingle(),
    supabase.from("fee_reminders").select("id, channel, amount_xof, sent_at, sent_name").eq("student_id", s.id).order("sent_at", { ascending: false }).limit(5),
  ]);
  const lateFee = lf as LateFee | null, reminders = (rem ?? []) as { id: string; channel: Channel; amount_xof: number; sent_at: string; sent_name: string | null }[];
  return (
    <>
      <Link href="/admin/finances" className="link text-sm">← Finances</Link>
      <PageHeader title={`${s.first_name} ${s.last_name.toUpperCase()}`} subtitle={`N° d'identifiant ${s.matricule}${fees.balance ? ` · ${fees.balance.class_name}` : ""}${fees.year ? ` · ${fees.year.label}` : ""}`}
        actions={<Link href={`/admin/eleves/${s.id}`} className="btn-secondary">Fiche élève</Link>} />
      {fees.balance ? <BalanceCards b={fees.balance} /> : <div className="mb-6"><Empty>Cet élève n&apos;est inscrit dans aucune classe cette année.</Empty></div>}
      <div className="grid gap-6 *:min-w-0 xl:grid-cols-2">
        <div className="space-y-6">
          <section className="card">
            <h2 className="mb-4 font-semibold text-navy">Enregistrer un paiement reçu</h2>
            <Form action={recordPayment} className="grid gap-4 sm:grid-cols-2" resetOnSuccess>
              <input type="hidden" name="student_id" value={s.id} />
              <Field name="amount" label="Montant (FCFA)" required placeholder="35 000" />
              <Field name="paid_on" label="Reçu le" type="date" required defaultValue={todayDakar()} />
              <Field name="method" label="Moyen de paiement" required>
                <select id="f-method" name="method" className="input" defaultValue="especes">
                  {["especes", "wave", "orange_money", "cheque", "virement", "autre"].map((m) => <option key={m} value={m}>{PAYMENT_METHODS[m].replace(" (saisie manuelle)", "")}</option>)}
                </select>
              </Field>
              <Field name="reference" label="Référence" placeholder="N° de chèque ou de transaction" />
              <Field name="note" label="Objet" placeholder="ex. Mensualité de janvier" className="sm:col-span-2" />
              <div><Submit>Enregistrer le paiement</Submit></div>
            </Form>
          </section>
          <section className="card">
            <h2 className="mb-2 font-semibold text-navy">Paiements et reçus</h2>
            <PaymentList payments={fees.payments} action={(p) => p.cancelled_at ? null : (
              <details className="mt-1">
                <summary className="w-fit text-xs text-slate-500 hover:underline">Annuler ce paiement</summary>
                <Form action={cancelPayment} className="mt-2 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={p.id} />
                  <div className="min-w-52 flex-1"><input name="reason" aria-label="Motif de l'annulation" className="input" placeholder="Motif de l'annulation" maxLength={200} /></div>
                  <Submit className="btn-danger btn-sm">Annuler le paiement</Submit>
                </Form>
              </details>
            )} />
          </section>
        </div>
        <div className="space-y-6">
          {(lateFee || reminders.length > 0) && (
            <section className="card space-y-3" id="relance">
              <h2 className="font-semibold text-navy">Relance</h2>
              {lateFee ? <><p className="text-sm text-slate-600">{fmtXof(lateFee.late)} en retard à ce jour. Le message donne le détail des échéances et propose de demander un délai.</p>
                <RemindButtons student={s.id} contacts={lateFee.contacts} adult={isAdultSchool(active.school_type)} action={remindLateFees} whatsapp="/admin/impayes/whatsapp" /></>
                : <p className="text-sm text-slate-600">Tout est à jour.</p>}
              {reminders.length > 0 && <ul className="space-y-1 text-xs text-slate-500">{reminders.map((r) => <li key={r.id}>Relance {CHANNEL_LABEL[r.channel]} le {fmtDate(r.sent_at)}{r.sent_name ? ` · ${r.sent_name}` : ""} : {fmtXof(r.amount_xof)}</li>)}</ul>}
            </section>
          )}
          <section className="card">
            <h2 className="mb-3 font-semibold text-navy">Échéancier</h2>
            <ScheduleTable fees={fees} />
          </section>
          <section className="card">
            <h2 className="font-semibold text-navy">Bourse, remise ou supplément</h2>
            <ul className="mt-2 divide-y divide-slate-100 text-sm">
              {fees.adjustments.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2 py-2"><span>{a.label} · {fmtXof(a.amount_xof)}</span><ConfirmAction action={deleteAdjustment} label="Retirer" hidden={{ id: a.id }} /></li>
              ))}
            </ul>
            <Form action={addAdjustment} className="mt-3 grid gap-3 sm:grid-cols-3" resetOnSuccess>
              <input type="hidden" name="student_id" value={s.id} />
              <Field name="sens" label="Type"><select id="f-sens" name="sens" className="input"><option value="remise">Remise ou bourse</option><option value="supplement">Supplément</option></select></Field>
              <Field name="adj_label" label="Motif" required placeholder="ex. Bourse d'excellence" />
              <Field name="adj_amount" label="Montant (FCFA)" required />
              <div><Submit className="btn-secondary">Ajouter</Submit></div>
            </Form>
          </section>
        </div>
      </div>
    </>
  );
}
