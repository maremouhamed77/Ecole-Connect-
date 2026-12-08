import Link from "next/link";
import { Badge, PageHeader, Stat } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth";
import { dueWithin, fmtDate, fmtXof } from "@/lib/format";

export const metadata = { title: "Super Administrateur" };

export default async function SuperHome() {
  const { supabase } = await requireSuperAdmin();
  const [{ data: schools }, { data: stats }] = await Promise.all([
    supabase.from("schools").select("id, name, code, status, city, trial_ends_on, subscription_ends_on, is_demo, plans(name, monthly_price_xof)").order("created_at", { ascending: false }),
    supabase.rpc("platform_school_stats"),
  ]);
  const st = new Map((stats ?? []).map((s: { school_id: string }) => [s.school_id, s])) as Map<string, { students: number; teachers: number; users: number }>;
  const list = schools ?? [];
  const by = (s: string) => list.filter((x) => x.status === s).length;
  const mrr = list.filter((x) => x.status === "actif").reduce((a, x) => a + ((x.plans as unknown as { monthly_price_xof: number | null })?.monthly_price_xof ?? 0), 0);
  const students = [...st.values()].reduce((a, s) => a + Number(s.students), 0);
  const soon = list.filter((x) => {
    const d = x.status === "essai" ? x.trial_ends_on : x.subscription_ends_on;
    return dueWithin(d, 15);
  });
  return (
    <>
      <PageHeader title="Plateforme ÉcoleConnect" subtitle="Vue globale : statistiques agrégées uniquement, sans accès aux données scolaires privées."
        actions={<Link href="/super-admin/etablissements" className="btn-primary">+ Nouvel établissement</Link>} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Établissements" value={list.length} />
        <Stat label="Actifs" value={by("actif")} tone="sky" />
        <Stat label="En essai" value={by("essai")} tone="accent" />
        <Stat label="Suspendus" value={by("suspendu")} tone="muted" />
        <Stat label="Élèves (total)" value={students} />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Stat label="Revenu mensuel théorique (établissements actifs)" value={fmtXof(mrr)} hint="Calculé à partir des formules. Facturation et encaissements : étape 8." />
        <div className="card">
          <p className="text-sm text-slate-500">Renouvellements / fins d&apos;essai sous 15 jours</p>
          <ul className="mt-2 space-y-1 text-sm">
            {soon.map((s) => <li key={s.id}><Link className="link" href={`/super-admin/etablissements/${s.id}`}>{s.name}</Link> — {fmtDate(s.status === "essai" ? s.trial_ends_on : s.subscription_ends_on)}</li>)}
            {!soon.length && <li className="text-slate-400">Aucun.</li>}
          </ul>
        </div>
      </div>
      <div className="card mt-6 overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>Établissement</th><th>Statut</th><th>Formule</th><th>Élèves</th><th>Enseignants</th><th>Utilisateurs</th></tr></thead>
          <tbody>
            {list.map((s) => {
              const x = st.get(s.id);
              return (
                <tr key={s.id}>
                  <td><Link href={`/super-admin/etablissements/${s.id}`} className="link">{s.name}</Link> <span className="text-xs text-slate-400">{s.code}</span> {s.is_demo && <Badge tone="amber">démo</Badge>}</td>
                  <td><Badge tone={s.status === "actif" ? "green" : s.status === "essai" ? "amber" : "red"}>{s.status}</Badge></td>
                  <td>{(s.plans as unknown as { name: string } | null)?.name ?? "—"}</td>
                  <td>{x?.students ?? 0}</td><td>{x?.teachers ?? 0}</td><td>{x?.users ?? 0}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
