import { Badge, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { FEES_STAFF } from "@/lib/staff";
import { fmtDate, fmtXof } from "@/lib/format";
import { INVOICE_STATUS, PAYMENT_METHODS, SCHOOL_STATUS } from "@/lib/labels";

export const metadata = { title: "Abonnement et factures" };

export default async function Subscription() {
  const { supabase, schoolId } = await requireRole("admin", FEES_STAFF);
  const [{ data: s }, { data: invoices }] = await Promise.all([
    supabase.from("schools").select("status, trial_ends_on, subscription_starts_on, subscription_ends_on, plans(name, monthly_price_xof)").eq("id", schoolId).single(),
    supabase.from("invoices").select("*").eq("school_id", schoolId).order("period_start", { ascending: false }),
  ]);
  const plan = s?.plans as unknown as { name: string; monthly_price_xof: number | null } | null;
  return (
    <>
      <PageHeader title="Abonnement et factures" />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card"><p className="text-sm text-slate-500">Statut</p><p className="mt-2"><Badge tone={SCHOOL_STATUS[s!.status].tone}>{SCHOOL_STATUS[s!.status].label}</Badge></p>
          <p className="mt-2 text-xs text-slate-500">{s!.status === "essai" ? `Essai jusqu'au ${fmtDate(s!.trial_ends_on)}` : `Jusqu'au ${fmtDate(s!.subscription_ends_on)}`}</p></div>
        <div className="card"><p className="text-sm text-slate-500">Formule</p><p className="mt-1 text-xl font-bold text-navy">{plan?.name ?? "—"}</p><p className="text-sm">{fmtXof(plan?.monthly_price_xof)} / mois</p></div>
        <div className="card text-sm text-slate-600">Paiement sur facture : virement, espèces ou mobile money. Le paiement en ligne Wave / Orange Money sera proposé après intégration avec un prestataire agréé.</div>
      </div>
      <div className="card mt-6 overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>Facture</th><th>Période</th><th>Montant</th><th>Échéance</th><th>Statut</th></tr></thead>
          <tbody>
            {invoices?.map((i) => (
              <tr key={i.id}><td>{i.number}<div className="text-xs text-slate-400">{i.label}</div></td><td>{fmtDate(i.period_start)} → {fmtDate(i.period_end)}</td>
                <td className="font-semibold">{fmtXof(i.amount_xof)}</td><td>{fmtDate(i.due_on)}</td>
                <td><Badge tone={INVOICE_STATUS[i.status].tone}>{INVOICE_STATUS[i.status].label}</Badge>{i.paid_on && <div className="text-xs text-slate-400">{fmtDate(i.paid_on)} · {PAYMENT_METHODS[i.payment_method]}</div>}</td></tr>
            ))}
            {!invoices?.length && <tr><td colSpan={5} className="text-slate-500">Aucune facture.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
