import Link from "next/link";
import { Badge, Empty, PageHeader, Stat } from "@/components/ui";
import type { requireRole } from "@/lib/auth";
import { hello, lastNameOf } from "@/lib/civilite";
import { todayDakar } from "@/lib/distance";
import { late, loadBalances, PAYMENT_SELECT, type Payment } from "@/lib/finances";
import { fmtDate, fmtXof } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/labels";
import { ATT_KIND, fmtDay } from "@/lib/scolarite";
import { currentYear } from "@/lib/school";
import { adapt } from "@/lib/terms";

type Ctx = Awaited<ReturnType<typeof requireRole>>;
type Person = { first_name: string; last_name: string; matricule: string } | null;
const nameOf = (p: Person) => (p ? `${p.last_name.toUpperCase()} ${p.first_name}` : "");
const greeting = (c: Ctx) => hello(c.profile?.civility, lastNameOf(c.profile?.full_name));

/** Accueil du surveillant : les absences du jour et les motifs envoyés par les familles. */
export async function AttendanceDashboard({ ctx }: { ctx: Ctx }) {
  const { supabase, schoolId, active } = ctx;
  const n = async (f: (q: any) => any) => // eslint-disable-line @typescript-eslint/no-explicit-any
    (await f(supabase.from("attendance").select("id", { count: "exact", head: true }).eq("school_id", schoolId))).count ?? 0;
  const today = todayDakar();
  const [abs, lates, unjust, pending, { data: rows }] = await Promise.all([
    n((q) => q.eq("day", today).eq("kind", "absence")), n((q) => q.eq("day", today).eq("kind", "retard")),
    n((q) => q.eq("kind", "absence").eq("justified", false)), n((q) => q.eq("justified", false).not("family_reason", "is", null)),
    supabase.from("attendance").select("id, kind, day, family_reason, students(first_name, last_name, matricule), classes(name)").eq("school_id", schoolId)
      .eq("justified", false).not("family_reason", "is", null).order("day", { ascending: false }).limit(6),
  ]);
  const list = (rows ?? []) as unknown as { id: string; kind: string; day: string; family_reason: string; students: Person; classes: { name: string } | null }[];
  return (
    <>
      <PageHeader title={greeting(ctx)} subtitle={`${active.school_name} · Vie scolaire`}
        actions={<Link href="/admin/absences" className="btn-primary">Absences et retards</Link>} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Absences aujourd'hui" value={abs} href="/admin/absences?filtre=toutes" />
        <Stat label="Retards aujourd'hui" value={lates} href="/admin/absences?filtre=toutes" tone="sky" />
        <Stat label="Motifs à valider" value={pending} href="/admin/absences?filtre=a_traiter" tone="accent" />
        <Stat label="Absences non justifiées" value={unjust} href="/admin/absences?filtre=non_justifiees" />
      </div>
      <section className="card mt-6">
        <h2 className="font-semibold text-navy">{adapt("Motifs envoyés par les familles", active.school_type)}</h2>
        {!list.length ? <p className="mt-3 text-sm text-slate-500">Aucun motif en attente.</p> : (
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {list.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2.5">
                <span><span className="font-medium">{nameOf(r.students)}</span> <span className="text-slate-500">· N° {r.students?.matricule} · {r.classes?.name} · {r.family_reason}</span></span>
                <span className="text-slate-500">{ATT_KIND[r.kind]} · {fmtDay(r.day)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/** Accueil du comptable : l'état des encaissements et les derniers paiements. */
export async function FeesDashboard({ ctx }: { ctx: Ctx }) {
  const { supabase, schoolId, active } = ctx;
  const [balances, year, { data: pay }] = await Promise.all([
    loadBalances(supabase, schoolId), currentYear(supabase, schoolId),
    supabase.from("fee_payments").select(`${PAYMENT_SELECT}, students(first_name, last_name, matricule)`).eq("school_id", schoolId)
      .order("paid_on", { ascending: false }).order("receipt_no", { ascending: false }).limit(8),
  ]);
  const payments = (pay ?? []) as unknown as (Payment & { students: Person })[];
  const sum = (f: (b: (typeof balances)[number]) => number) => balances.reduce((t, b) => t + f(b), 0);
  return (
    <>
      <PageHeader title={greeting(ctx)} subtitle={`${active.school_name} · Comptabilité${year ? ` ${year.label}` : ""}`}
        actions={<Link href="/admin/finances" className="btn-primary">Enregistrer un paiement</Link>} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Encaissé cette année" value={fmtXof(sum((b) => b.paid))} hint={`sur ${fmtXof(sum((b) => b.total))} attendus dans l'année`} href="/admin/finances" />
        <Stat label="En retard à ce jour" value={fmtXof(sum(late))} tone="accent" href="/admin/finances?retard=1" />
        <Stat label={adapt("Élèves en retard", active.school_type)} value={balances.filter((b) => late(b) > 0).length} href="/admin/finances?retard=1" />
      </div>
      <section className="card mt-6">
        <h2 className="font-semibold text-navy">Derniers paiements reçus</h2>
        {!payments.length ? <div className="mt-3"><Empty>Aucun paiement enregistré.</Empty></div> : (
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span><Link href={`/admin/finances/${p.student_id}`} className="link">{nameOf(p.students)}</Link>
                  <span className="text-slate-500"> · N° {p.students?.matricule} · reçu {p.receipt_no} · {(PAYMENT_METHODS[p.method] ?? p.method).replace(" (saisie manuelle)", "")} · {fmtDate(p.paid_on)}</span></span>
                {p.cancelled_at ? <Badge tone="red">Annulé</Badge> : <span className="font-semibold tabular-nums">{fmtXof(p.amount_xof)}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
