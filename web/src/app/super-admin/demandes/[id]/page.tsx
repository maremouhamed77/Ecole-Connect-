import Link from "next/link";
import { notFound } from "next/navigation";
import { convertLead, updateLead } from "@/app/super-admin/actions";
import { Field, Form, Submit } from "@/components/form";
import { Badge, PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { LEAD_KIND, LEAD_STATUS } from "@/lib/labels";

function suggestCode(name: string) {
  const words = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !["DES", "LES", "DE", "DU"].includes(w));
  return words.map((w) => w.slice(0, 4)).join("-").slice(0, 20) || "ECOLE";
}

export default async function Lead({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireSuperAdmin();
  const [{ data: l }, { data: plans }] = await Promise.all([
    supabase.from("leads").select("*, schools(id, name)").eq("id", id).maybeSingle(),
    supabase.from("plans").select("id, code, name").order("sort_order"),
  ]);
  if (!l) notFound();
  const st = LEAD_STATUS[l.status];
  const defaultPlan = plans?.find((p) => p.code === l.plan_code)?.id ?? plans?.find((p) => p.code === (l.student_count && l.student_count > 1000 ? "grand" : l.student_count && l.student_count <= 300 ? "petit" : "moyen"))?.id;
  return (
    <>
      <Link href="/super-admin/demandes" className="link text-sm">← Demandes</Link>
      <PageHeader title={l.school_name} subtitle={`${LEAD_KIND[l.kind]} · reçue le ${fmtDateTime(l.created_at)}`} actions={<Badge tone={st.tone}>{st.label}</Badge>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card">
          <h2 className="font-semibold text-navy">Demandeur</h2>
          <dl className="mt-3 space-y-2 text-sm">
            {[["Nom", l.contact_name], ["Fonction", l.contact_role], ["Téléphone", l.phone], ["E-mail", l.email], ["Ville", l.city],
              ["Type", l.school_type], ["Élèves (approx.)", l.student_count], ["Formule envisagée", plans?.find((p) => p.code === l.plan_code)?.name]].map(([k, v]) => (
              <div key={k as string} className="flex justify-between gap-3"><dt className="text-slate-500">{k}</dt><dd className="text-right">{v ?? "—"}</dd></div>
            ))}
          </dl>
          {l.message && <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm whitespace-pre-line">{l.message}</p>}
          <div className="mt-4 flex gap-2">
            <a href={`tel:${l.phone.replace(/\s/g, "")}`} className="btn-secondary btn-sm">Appeler</a>
            <a href={`mailto:${l.email}`} className="btn-secondary btn-sm">Écrire</a>
          </div>
        </section>

        {l.school_id ? (
          <section className="card lg:col-span-2">
            <h2 className="font-semibold text-navy">Établissement créé</h2>
            <p className="mt-2 text-sm">Cette demande a été convertie : <Link className="link" href={`/super-admin/etablissements/${l.school_id}`}>{(l.schools as { name: string } | null)?.name}</Link>.</p>
          </section>
        ) : (
          <div className="space-y-6 lg:col-span-2">
            <section className="card">
              <h2 className="mb-3 font-semibold text-navy">Suivi de la demande</h2>
              <Form action={updateLead} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="id" value={id} />
                <Field name="status" label="Étape">
                  <select id="f-status" name="status" defaultValue={l.status} className="input">
                    {["nouvelle", "en_attente", "demo_programmee", "refusee"].map((k) => <option key={k} value={k}>{LEAD_STATUS[k].label}</option>)}
                  </select>
                </Field>
                <Field name="demo_at" label="Date de démonstration" type="datetime-local" defaultValue={l.demo_at ? new Date(l.demo_at).toISOString().slice(0, 16) : ""} />
                <Field name="internal_notes" label="Notes internes" className="sm:col-span-2">
                  <textarea id="f-internal_notes" name="internal_notes" rows={3} defaultValue={l.internal_notes ?? ""} className="input" />
                </Field>
                <div><Submit className="btn-secondary">Enregistrer</Submit></div>
              </Form>
            </section>
            <section className="card ring-2 ring-accent/40">
              <h2 className="font-semibold text-navy">Valider et créer l&apos;établissement</h2>
              <p className="mt-1 mb-4 text-sm text-slate-500">Crée l&apos;espace sécurisé en période d&apos;essai et le compte du chef d&apos;établissement, qui sera guidé par l&apos;assistant de configuration.</p>
              <Form action={convertLead} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="lead_id" value={id} />
                <Field name="name" label="Nom officiel" required defaultValue={l.school_name} className="sm:col-span-2" />
                <Field name="code" label="Code établissement" required defaultValue={suggestCode(l.school_name)} />
                <Field name="plan_id" label="Formule">
                  <select id="f-plan_id" name="plan_id" defaultValue={defaultPlan} className="input">{plans?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                </Field>
                <Field name="school_type" label="Type">
                  <select id="f-school_type" name="school_type" defaultValue={l.school_type ?? "lycee"} className="input">
                    <option value="lycee">Lycée</option><option value="college">Collège</option><option value="superieur">Supérieur</option><option value="formation_pro">Formation pro.</option><option value="autre">Autre</option>
                  </select>
                </Field>
                <Field name="city" label="Ville" defaultValue={l.city} />
                <Field name="admin_name" label="Chef d'établissement" required defaultValue={l.contact_name} />
                <Field name="admin_email" label="E-mail de connexion" type="email" required defaultValue={l.email} />
                <Field name="admin_title" label="Fonction">
                  <select id="f-admin_title" name="admin_title" className="input" defaultValue={l.contact_role === "Directeur" ? "Directeur" : "Proviseur"}><option>Proviseur</option><option>Directeur</option><option>Directrice</option><option>Principal</option></select>
                </Field>
                <div className="flex items-end"><Submit className="btn-accent">Créer l&apos;établissement</Submit></div>
              </Form>
            </section>
          </div>
        )}
      </div>
    </>
  );
}
