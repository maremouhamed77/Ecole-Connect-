import { BalanceCards, PaymentList, ScheduleTable } from "./fee-tables";
import { KidSwitcher } from "./scolarite";
import { Empty, PageHeader } from "./ui";
import { familyContext, type FamilyRole } from "@/lib/family-data";
import { loadStudentFees } from "@/lib/finances";
import { kidName } from "@/lib/family";

/** Frais de scolarité vus par le responsable. Consultation seule : le paiement se fait auprès de l'école. */
export async function FamilyFinances({ role, searchParams }: { role: FamilyRole; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { supabase, schoolId, kids, kid, base } = await familyContext(role, sp.enfant);
  if (!kid) return (<><PageHeader title="Frais de scolarité" /><Empty>Aucun dossier actif. Contactez le secrétariat.</Empty></>);
  const fees = await loadStudentFees(supabase, schoolId, kid.id);
  return (
    <>
      <PageHeader title="Frais de scolarité" subtitle={`${kidName(kid)}${fees.year ? ` · ${fees.year.label}` : ""}`} />
      <KidSwitcher kids={kids} current={kid} path={`${base}/finances`} />
      {fees.balance && <BalanceCards b={fees.balance} />}
      <div className="grid gap-6 *:min-w-0 xl:grid-cols-2">
        <section className="card"><h2 className="mb-3 font-semibold text-navy">Échéancier</h2><ScheduleTable fees={fees} /></section>
        <section className="card"><h2 className="mb-2 font-semibold text-navy">Paiements et reçus</h2><PaymentList payments={fees.payments} />
          <p className="mt-3 text-xs text-slate-500">Les paiements se font auprès de l&apos;établissement, qui les enregistre ici.</p></section>
      </div>
    </>
  );
}
