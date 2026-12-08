import Link from "next/link";
import { createSchool } from "@/app/super-admin/actions";
import { Field, Form, Submit } from "@/components/form";
import { Badge, PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth";

export const metadata = { title: "Établissements" };

export default async function Schools() {
  const { supabase } = await requireSuperAdmin();
  const [{ data: schools }, { data: plans }] = await Promise.all([
    supabase.from("schools").select("id, name, code, city, status, is_demo").order("name"),
    supabase.from("plans").select("id, name").eq("active", true).order("monthly_price_xof"),
  ]);
  return (
    <>
      <PageHeader title="Établissements" />
      <div className="grid gap-6 lg:grid-cols-5">
        <section className="card lg:col-span-2">
          <h2 className="mb-3 font-semibold text-navy">Créer un établissement</h2>
          <Form action={createSchool} className="space-y-3" resetOnSuccess>
            <Field name="name" label="Nom" required placeholder="ex. Université Professionnelle …" />
            <div className="grid grid-cols-2 gap-3">
              <Field name="code" label="Code" required placeholder="ex. UNIPRO" />
              <Field name="school_type" label="Type">
                <select id="f-school_type" name="school_type" className="input" defaultValue="lycee">
                  <option value="lycee">Lycée</option><option value="college">Collège</option><option value="superieur">Supérieur</option>
                  <option value="formation_pro">Formation pro.</option><option value="autre">Autre</option>
                </select>
              </Field>
              <Field name="city" label="Ville" defaultValue="Dakar" />
              <Field name="plan_id" label="Formule">
                <select id="f-plan_id" name="plan_id" className="input">{plans?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              </Field>
            </div>
            <Field name="address" label="Adresse" />
            <p className="pt-2 text-sm font-semibold text-slate-700">Premier administrateur</p>
            <Field name="admin_name" label="Nom complet" required />
            <div className="grid grid-cols-2 gap-3">
              <Field name="admin_email" label="E-mail" type="email" required />
              <Field name="admin_title" label="Fonction">
                <select id="f-admin_title" name="admin_title" className="input"><option>Proviseur</option><option>Directeur</option><option>Directrice</option><option>Secrétariat</option></select>
              </Field>
            </div>
            <Submit>Créer l&apos;établissement</Submit>
          </Form>
        </section>
        <section className="card overflow-x-auto p-0 lg:col-span-3">
          <table className="table">
            <thead><tr><th>Nom</th><th>Code</th><th>Ville</th><th>Statut</th></tr></thead>
            <tbody>
              {schools?.map((s) => (
                <tr key={s.id}>
                  <td><Link href={`/super-admin/etablissements/${s.id}`} className="link">{s.name}</Link> {s.is_demo && <Badge tone="amber">démo</Badge>}</td>
                  <td className="font-mono text-xs">{s.code}</td><td>{s.city}</td>
                  <td><Badge tone={s.status === "actif" ? "green" : s.status === "essai" ? "amber" : "red"}>{s.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}
