import Link from "next/link";
import { openSupport } from "@/app/super-admin/actions";
import { Field, Form, Submit } from "@/components/form";
import { Badge, PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Accès support" };

export default async function Support({ searchParams }: { searchParams: Promise<{ ecole?: string }> }) {
  const { ecole } = await searchParams;
  const { supabase } = await requireSuperAdmin();
  const [{ data: schools }, { data: grants }] = await Promise.all([
    supabase.from("schools").select("id, name").order("name"),
    supabase.from("support_access_grants").select("*, schools(name)").order("created_at", { ascending: false }).limit(50),
  ]);
  return (
    <>
      <PageHeader title="Accès support exceptionnel"
        subtitle="Par défaut, ÉcoleConnect ne voit aucune donnée scolaire. Un accès doit être justifié, il est limité à 2 h, en lecture seule, et visible par l'établissement dans son journal." />
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card">
          <Form action={openSupport} className="space-y-3">
            <Field name="school_id" label="Établissement" required>
              <select id="f-school_id" name="school_id" defaultValue={ecole ?? ""} className="input">
                <option value="">— Choisir —</option>{schools?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field name="reason" label="Justification" required placeholder="ex. Ticket 128 : import Excel bloqué, demande du proviseur" />
            <Field name="hours" label="Durée">
              <select id="f-hours" name="hours" className="input"><option value="1">1 heure</option><option value="2">2 heures</option></select>
            </Field>
            <Submit className="btn-accent">Ouvrir l&apos;accès (tracé)</Submit>
          </Form>
        </section>
        <section className="card overflow-x-auto p-0 lg:col-span-2">
          <table className="table">
            <thead><tr><th>Date</th><th>Établissement</th><th>Justification</th><th>Expire</th></tr></thead>
            <tbody>
              {grants?.map((g) => {
                const live = new Date(g.expires_at) > new Date();
                return (
                  <tr key={g.id}>
                    <td className="text-xs">{fmtDateTime(g.created_at)}</td>
                    <td>{live ? <Link className="link" href={`/super-admin/acces-support/${g.school_id}`}>{(g.schools as { name: string }).name}</Link> : (g.schools as { name: string }).name}</td>
                    <td className="text-sm">{g.reason}</td>
                    <td>{live ? <Badge tone="amber">{fmtDateTime(g.expires_at)}</Badge> : <Badge>expiré</Badge>}</td>
                  </tr>
                );
              })}
              {!grants?.length && <tr><td colSpan={4} className="text-slate-500">Aucun accès demandé.</td></tr>}
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}
