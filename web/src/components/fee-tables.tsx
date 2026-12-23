import { FileDown } from "lucide-react";
import { Badge } from "./ui";
import type { loadStudentFees, Payment } from "@/lib/finances";
import { todayDakar } from "@/lib/distance";
import { fmtDate, fmtXof } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/labels";

type Fees = Awaited<ReturnType<typeof loadStudentFees>>;

export function BalanceCards({ b }: { b: NonNullable<Fees["balance"]> }) {
  const rest = b.total - b.paid, lateNow = Math.max(0, b.due_now - b.paid);
  const card = (label: string, value: string, tone: string) => (
    <div className="card"><p className="text-sm text-slate-500">{label}</p><p className={"mt-1 text-2xl font-bold tabular-nums " + tone}>{value}</p></div>
  );
  return (
    <div className="mb-6 grid gap-4 sm:grid-cols-3">
      {card("À payer maintenant", lateNow ? fmtXof(lateNow) : "Rien, tout est à jour", lateNow ? "text-red-700" : "text-emerald-700")}
      {card("Déjà payé cette année", fmtXof(b.paid), "text-navy")}
      {card(rest < 0 ? "Avance" : "Reste sur l'année", fmtXof(Math.abs(rest)), "text-navy")}
    </div>
  );
}

export function ScheduleTable({ fees }: { fees: Fees }) {
  const today = todayDakar();
  if (!fees.schedule.length && !fees.adjustments.length) return <p className="text-sm text-slate-500">Aucun frais défini pour cette année.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead><tr><th>Échéance</th><th>Frais</th><th className="text-right">Montant</th><th className="text-right">État</th></tr></thead>
        <tbody>
          {fees.adjustments.map((a) => (
            <tr key={a.id}><td>–</td><td className="font-medium text-navy">{a.label}</td><td className="text-right whitespace-nowrap tabular-nums">{fmtXof(a.amount_xof)}</td>
              <td className="text-right"><Badge tone="sky">{a.amount_xof < 0 ? "Remise" : "Supplément"}</Badge></td></tr>
          ))}
          {fees.schedule.map((i) => (
            <tr key={i.id}><td className="whitespace-nowrap">{fmtDate(i.due_on)}</td><td className="font-medium text-navy">{i.label}</td>
              <td className="text-right whitespace-nowrap tabular-nums">{fmtXof(i.amount_xof)}</td>
              <td className="text-right">{i.covered >= i.amount_xof ? <Badge tone="green">Payé</Badge> : i.due_on < today ? <Badge tone="red">{i.covered ? `Reste ${fmtXof(i.amount_xof - i.covered)}` : "En retard"}</Badge>
                : <Badge>{i.covered ? `Reste ${fmtXof(i.amount_xof - i.covered)}` : "À venir"}</Badge>}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PaymentList({ payments, action }: { payments: Payment[]; action?: (p: Payment) => React.ReactNode }) {
  if (!payments.length) return <p className="text-sm text-slate-500">Aucun paiement enregistré.</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {payments.map((p) => (
        <li key={p.id} className="py-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className={"font-semibold " + (p.cancelled_at ? "text-slate-500 line-through" : "text-navy")}>{fmtXof(p.amount_xof)}</p>
              <p className="text-slate-500">{fmtDate(p.paid_on)} · {(PAYMENT_METHODS[p.method] ?? p.method).replace(" (saisie manuelle)", "")}{p.reference ? ` · réf. ${p.reference}` : ""} · reçu {p.receipt_no}</p>
              {p.note && <p className="text-slate-500">{p.note}</p>}
              {p.cancelled_at && <p className="text-red-700">Annulé le {fmtDate(p.cancelled_at)} : {p.cancel_reason}</p>}
            </div>
            <a href={`/recus/${p.id}`} target="_blank" className="btn-secondary btn-sm"><FileDown size={14} aria-hidden /> Reçu PDF</a>
          </div>
          {action?.(p)}
        </li>
      ))}
    </ul>
  );
}
