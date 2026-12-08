import Link from "next/link";
import { BarList } from "@/components/bar-list";
import { Badge, PageHeader, Stat } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth";
import { dueWithin, fmtDate, fmtXof } from "@/lib/format";
import { LEAD_STATUS, SCHOOL_STATUS } from "@/lib/labels";
import { createServiceClient } from "@/lib/supabase/server";

export const metadata = { title: "Super Administrateur" };

export default async function SuperHome() {
  const { supabase } = await requireSuperAdmin();
  await createServiceClient().rpc("refresh_school_statuses"); // essais / abonnements arrivés à échéance → « expiré »
  const [{ data: schools }, { data: stats }, { data: leads }, { data: invoices }, { count: tickets }] = await Promise.all([
    supabase.from("schools").select("id, name, code, status, trial_ends_on, subscription_ends_on, is_demo, plans(name, monthly_price_xof)").order("created_at", { ascending: false }),
    supabase.rpc("platform_school_stats"),
    supabase.from("leads").select("id, kind, status, school_name, created_at, demo_at").order("created_at", { ascending: false }),
    supabase.from("invoices").select("amount_xof, status, due_on"),
    supabase.from("support_tickets").select("*", { count: "exact", head: true }).neq("status", "resolu"),
  ]);
  type St = { school_id: string; students: number; users: number };
  const list = schools ?? [];
  const st = (stats ?? []) as St[];
  const by = (s: string) => list.filter((x) => x.status === s).length;
  const price = (x: (typeof list)[number]) => (x.plans as unknown as { monthly_price_xof: number | null } | null)?.monthly_price_xof ?? 0;
  const mrr = list.filter((x) => x.status === "actif").reduce((a, x) => a + price(x), 0);
  const users = st.reduce((a, s) => a + Number(s.users), 0);
  const unpaid = (invoices ?? []).filter((i) => i.status === "a_payer");
  const openLeads = (leads ?? []).filter((l) => !["convertie", "refusee"].includes(l.status));
  const soon = list.filter((x) => ["essai", "actif"].includes(x.status) && dueWithin(x.status === "essai" ? x.trial_ends_on : x.subscription_ends_on, 15));
  const planRevenue = new Map<string, number>();
  list.filter((x) => x.status === "actif").forEach((x) => {
    const n = (x.plans as unknown as { name: string } | null)?.name ?? "Sans formule";
    planRevenue.set(n, (planRevenue.get(n) ?? 0) + price(x));
  });

  return (
    <>
      <PageHeader title="Plateforme ÉcoleConnect" subtitle="Statistiques agrégées : aucune donnée scolaire nominative n'est visible ici."
        actions={<Link href="/super-admin/demandes" className="btn-primary">Traiter les demandes ({openLeads.length})</Link>} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Établissements" value={list.length} href="/super-admin/etablissements" />
        <Stat label="Abonnés actifs" value={by("actif")} tone="sky" />
        <Stat label="En essai gratuit" value={by("essai")} tone="accent" href="/super-admin/etablissements?statut=essai" />
        <Stat label="Utilisateurs (total)" value={users} />
        <Stat label="Revenu mensuel récurrent" value={fmtXof(mrr)} hint="Formules des établissements actifs" />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Factures impayées" value={unpaid.length} hint={fmtXof(unpaid.reduce((a, i) => a + i.amount_xof, 0))} tone="accent" href="/super-admin/factures?statut=a_payer" />
        <Stat label="Demandes de démonstration" value={openLeads.filter((l) => l.kind === "demo").length} href="/super-admin/demandes" />
        <Stat label="Nouvelles demandes d'inscription" value={openLeads.filter((l) => l.kind === "inscription").length} href="/super-admin/demandes" />
        <Stat label="Tickets d'assistance ouverts" value={tickets ?? 0} href="/super-admin/assistance" tone="sky" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <BarList title="Établissements par statut" rows={Object.entries(SCHOOL_STATUS).map(([k, v]) => ({ label: v.label, value: by(k) }))} />
        <BarList title="Demandes commerciales par étape" rows={Object.entries(LEAD_STATUS).map(([k, v]) => ({ label: v.label, value: (leads ?? []).filter((l) => l.status === k).length }))} />
        <BarList title="Revenu mensuel par formule" rows={[...planRevenue].map(([label, value]) => ({ label, value }))} format={fmtXof} empty="Aucun établissement abonné actif pour l'instant." />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="font-semibold text-navy">Dernières demandes</h2>
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {(leads ?? []).slice(0, 6).map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-2 py-2">
                <Link href={`/super-admin/demandes/${l.id}`} className="link">{l.school_name}</Link>
                <Badge tone={LEAD_STATUS[l.status].tone}>{LEAD_STATUS[l.status].label}</Badge>
              </li>
            ))}
            {!leads?.length && <li className="py-2 text-slate-400">Aucune demande.</li>}
          </ul>
        </section>
        <section className="card">
          <h2 className="font-semibold text-navy">Échéances sous 15 jours (rappels de renouvellement)</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {soon.map((s) => (
              <li key={s.id} className="flex justify-between"><Link className="link" href={`/super-admin/etablissements/${s.id}`}>{s.name}</Link>
                <span>{SCHOOL_STATUS[s.status].label} · {fmtDate(s.status === "essai" ? s.trial_ends_on : s.subscription_ends_on)}</span></li>
            ))}
            {!soon.length && <li className="text-slate-400">Aucune.</li>}
          </ul>
          <p className="mt-3 text-xs text-slate-400">L&apos;envoi automatique des rappels (e-mail/SMS) sera activé avec les services de messagerie.</p>
        </section>
      </div>
    </>
  );
}
