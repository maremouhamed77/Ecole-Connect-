import { savePlan, saveTrialDays } from "@/app/super-admin/actions";
import { Field, Form, Submit } from "@/components/form";
import { PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth";

export const metadata = { title: "Formules et abonnements" };

export default async function Plans() {
  const { supabase } = await requireSuperAdmin();
  const [{ data: plans }, { data: settings }] = await Promise.all([
    supabase.from("plans").select("*").order("sort_order").order("monthly_price_xof", { nullsFirst: false }),
    supabase.from("platform_settings").select("*").single(),
  ]);
  return (
    <>
      <PageHeader title="Formules et abonnements" subtitle="Tarifs indicatifs, modifiables à tout moment. L'accès des parents/tuteurs et élèves n'est jamais facturé individuellement." />
      <div className="grid gap-4 lg:grid-cols-2">
        {plans?.map((p) => (
          <section key={p.id} className="card">
            <Form action={savePlan} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="id" value={p.id} />
              <Field name="name" label={`Formule (${p.code})`} required defaultValue={p.name} className="sm:col-span-2" />
              <Field name="monthly_price_xof" label="Prix mensuel (FCFA)" type="number" defaultValue={p.monthly_price_xof} hint="Vide = tarif personnalisé" />
              <Field name="max_students" label="Élèves maximum" type="number" defaultValue={p.max_students} hint="Vide = illimité" />
              <Field name="description" label="Description" defaultValue={p.description} className="sm:col-span-2" />
              <Field name="features" label="Avantages affichés sur le site (un par ligne)" className="sm:col-span-2">
                <textarea id={`feat-${p.id}`} name="features" rows={4} defaultValue={(p.features ?? []).join("\n")} className="input" />
              </Field>
              <Field name="sort_order" label="Ordre d'affichage" type="number" defaultValue={p.sort_order} />
              <div className="space-y-1 pt-6 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={p.active} className="accent-navy" /> Proposée sur le site</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="highlighted" defaultChecked={p.highlighted} className="accent-navy" /> Mise en avant</label>
              </div>
              <div className="text-right"><Submit className="btn-secondary btn-sm">Enregistrer</Submit></div>
            </Form>
          </section>
        ))}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 font-semibold text-navy">Nouvelle formule</h2>
          <Form action={savePlan} className="grid gap-3 sm:grid-cols-2" resetOnSuccess>
            <Field name="code" label="Code" required placeholder="ex. premium" /><Field name="name" label="Nom" required />
            <Field name="monthly_price_xof" label="Prix mensuel (FCFA)" type="number" /><Field name="max_students" label="Élèves maximum" type="number" />
            <div><Submit>Ajouter</Submit></div>
          </Form>
        </section>
        <section className="card">
          <h2 className="mb-3 font-semibold text-navy">Période d&apos;essai</h2>
          <Form action={saveTrialDays} className="flex items-end gap-3">
            <Field name="trial_days" label="Durée (jours) pour les nouveaux établissements" type="number" defaultValue={settings?.trial_days} />
            <Submit className="btn-secondary">Enregistrer</Submit>
          </Form>
        </section>
      </div>
    </>
  );
}
