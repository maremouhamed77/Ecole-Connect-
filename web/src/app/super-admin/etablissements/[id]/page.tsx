import Link from "next/link";
import { notFound } from "next/navigation";
import { setSchoolStatus, updateSubscription } from "@/app/super-admin/actions";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { Badge, PageHeader, Stat } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth";

export default async function SchoolAdmin({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireSuperAdmin();
  const [{ data: s }, { data: plans }, { data: stats }] = await Promise.all([
    supabase.from("schools").select("*").eq("id", id).maybeSingle(),
    supabase.from("plans").select("id, name").order("monthly_price_xof"),
    supabase.rpc("platform_school_stats"),
  ]);
  if (!s) notFound();
  const x = (stats ?? []).find((r: { school_id: string }) => r.school_id === id) as { students: number; teachers: number; classes: number; users: number } | undefined;
  return (
    <>
      <Link href="/super-admin/etablissements" className="link text-sm">← Établissements</Link>
      <PageHeader title={s.name} subtitle={`${s.code} · ${s.city ?? ""}`}
        actions={<Badge tone={s.status === "actif" ? "green" : s.status === "essai" ? "amber" : "red"}>{s.status}</Badge>} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Élèves" value={x?.students ?? 0} /><Stat label="Enseignants" value={x?.teachers ?? 0} />
        <Stat label="Classes" value={x?.classes ?? 0} /><Stat label="Comptes" value={x?.users ?? 0} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <h2 className="mb-3 font-semibold text-navy">Abonnement</h2>
          <Form action={updateSubscription} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="id" value={id} />
            <Field name="status" label="Statut">
              <select id="f-status" name="status" defaultValue={s.status} className="input"><option value="essai">Essai gratuit</option><option value="actif">Abonné actif</option><option value="expire">Abonnement expiré</option><option value="suspendu">Suspendu</option></select>
            </Field>
            <Field name="plan_id" label="Formule">
              <select id="f-plan_id" name="plan_id" defaultValue={s.plan_id ?? ""} className="input"><option value="">—</option>{plans?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            </Field>
            <Field name="trial_ends_on" label="Fin de l'essai" type="date" defaultValue={s.trial_ends_on} />
            <span />
            <Field name="subscription_starts_on" label="Début d'abonnement" type="date" defaultValue={s.subscription_starts_on} />
            <Field name="subscription_ends_on" label="Fin d'abonnement" type="date" defaultValue={s.subscription_ends_on} />
            <div><Submit>Enregistrer</Submit></div>
          </Form>
          <Link href={`/super-admin/factures?ecole=${id}`} className="link mt-4 block text-sm">Voir les factures de cet établissement →</Link>
        </section>
        <section className="card space-y-3">
          <h2 className="font-semibold text-navy">Actions</h2>
          {s.status === "suspendu"
            ? <ConfirmAction action={setSchoolStatus} label="Réactiver l'établissement" className="btn-secondary btn-sm" hidden={{ id, status: "actif" }} />
            : <ConfirmAction action={setSchoolStatus} label="Suspendre l'établissement" confirmLabel="Confirmer la suspension" hidden={{ id, status: "suspendu" }} />}
          <p className="text-xs text-slate-500">La suspension bloque l&apos;accès de tous les utilisateurs de l&apos;établissement. Les données sont conservées.</p>
          <Link href={`/super-admin/acces-support?ecole=${id}`} className="link block text-sm">Demander un accès support justifié →</Link>
        </section>
      </div>
    </>
  );
}
