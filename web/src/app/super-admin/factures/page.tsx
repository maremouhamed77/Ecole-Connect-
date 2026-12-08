import Link from "next/link";
import { cancelInvoice, createInvoice, recordPayment } from "@/app/super-admin/actions";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { Badge, Empty, PageHeader, Stat } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth";
import { fmtDate, fmtXof } from "@/lib/format";
import { INVOICE_STATUS, PAYMENT_METHODS } from "@/lib/labels";

export const metadata = { title: "Factures" };

export default async function Invoices({ searchParams }: { searchParams: Promise<{ statut?: string; ecole?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireSuperAdmin();
  const [{ data: all }, { data: schools }] = await Promise.all([
    supabase.from("invoices").select("*, schools(name)").order("created_at", { ascending: false }),
    supabase.from("schools").select("id, name, plans(monthly_price_xof, name)").order("name"),
  ]);
  const rows = (all ?? []).filter((i) => (!sp.statut || i.status === sp.statut) && (!sp.ecole || i.school_id === sp.ecole));
  const sum = (s: string) => (all ?? []).filter((i) => i.status === s).reduce((a, i) => a + i.amount_xof, 0);
  const today = new Date().toISOString().slice(0, 10);
  const first = today.slice(0, 8) + "01";
  return (
    <>
      <PageHeader title="Factures d'abonnement" subtitle="Les paiements sont enregistrés manuellement après réception. Aucun paiement en ligne n'est simulé." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat label="À encaisser" value={fmtXof(sum("a_payer"))} tone="accent" href="?statut=a_payer" />
        <Stat label="Encaissé" value={fmtXof(sum("payee"))} href="?statut=payee" />
        <Stat label="Factures" value={(all ?? []).length} tone="sky" href="/super-admin/factures" />
      </div>
      <details className="card mt-6">
        <summary className="cursor-pointer font-semibold text-navy">+ Nouvelle facture</summary>
        <Form action={createInvoice} className="mt-4 grid gap-3 sm:grid-cols-3" resetOnSuccess>
          <Field name="school_id" label="Établissement" required className="sm:col-span-2">
            <select id="f-school_id" name="school_id" className="input" defaultValue="">
              <option value="">— Choisir —</option>
              {schools?.map((s) => <option key={s.id} value={s.id}>{s.name} ({(s.plans as unknown as { name: string } | null)?.name ?? "sans formule"} · {fmtXof((s.plans as unknown as { monthly_price_xof: number | null } | null)?.monthly_price_xof)})</option>)}
            </select>
          </Field>
          <Field name="amount_xof" label="Montant (FCFA)" type="number" required />
          <Field name="label" label="Libellé" defaultValue="Abonnement ÉcoleConnect" className="sm:col-span-3" />
          <Field name="period_start" label="Début de période" type="date" defaultValue={first} />
          <Field name="period_end" label="Fin de période" type="date" />
          <Field name="due_on" label="Échéance" type="date" />
          <div><Submit>Créer la facture</Submit></div>
        </Form>
      </details>
      <div className="mt-6">
        {!rows.length ? <Empty>Aucune facture.</Empty> : (
          <div className="space-y-3">
            {rows.map((i) => (
              <div key={i.id} className="card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-navy">{i.number} · {(i.schools as { name: string }).name}</p>
                    <p className="text-sm text-slate-500">{i.label} · du {fmtDate(i.period_start)} au {fmtDate(i.period_end)} · échéance {fmtDate(i.due_on)}</p>
                    {i.status === "payee" && <p className="text-sm text-emerald-700">Payée le {fmtDate(i.paid_on)} · {PAYMENT_METHODS[i.payment_method] ?? i.payment_method}{i.payment_reference ? ` · réf. ${i.payment_reference}` : ""}</p>}
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-bold">{fmtXof(i.amount_xof)}</p>
                    <Badge tone={i.status === "a_payer" && i.due_on < today ? "red" : INVOICE_STATUS[i.status].tone}>{i.status === "a_payer" && i.due_on < today ? "En retard" : INVOICE_STATUS[i.status].label}</Badge>
                  </div>
                </div>
                {i.status === "a_payer" && (
                  <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3">
                    <Form action={recordPayment} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="id" value={i.id} />
                      <select name="payment_method" className="input w-auto" defaultValue="" aria-label="Mode de paiement">
                        <option value="">Mode de paiement…</option>{Object.entries(PAYMENT_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                      <input name="paid_on" type="date" defaultValue={today} className="input w-auto" aria-label="Date" />
                      <input name="payment_reference" placeholder="Référence (facultatif)" className="input w-48" />
                      <Submit className="btn-secondary btn-sm">Enregistrer le paiement</Submit>
                    </Form>
                    <ConfirmAction action={cancelInvoice} label="Annuler la facture" hidden={{ id: i.id }} />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      <p className="mt-4 text-xs text-slate-400">Facture PDF et envoi automatique : prévus avec le module financier (étape 8). <Link className="link" href="/super-admin/abonnements">Tarifs</Link></p>
    </>
  );
}
