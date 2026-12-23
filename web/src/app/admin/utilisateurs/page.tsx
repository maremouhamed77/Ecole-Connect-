import { CivilityField } from "@/components/civility-field";
import { addStaff, setMembershipActive } from "@/app/admin/actions";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { Badge, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "Équipe administrative" };
const TITLES = ["Proviseur", "Directeur", "Directrice", "Censeur", "Surveillant général", "Secrétariat", "Intendance", "Comptabilité"];

export default async function Staff() {
  const { supabase, schoolId, user } = await requireRole("admin");
  const { data: ms } = await supabase.from("memberships").select("*").eq("school_id", schoolId).eq("role", "admin").order("created_at");
  const ids = (ms ?? []).map((m) => m.user_id);
  const { data: profiles } = await supabase.from("profiles").select("id, full_name").in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
  const name = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
  return (
    <>
      <PageHeader title="Équipe administrative" subtitle="Personnes ayant accès à l'espace Administration." />
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card overflow-x-auto p-0 lg:col-span-2">
          <table className="table">
            <thead><tr><th>Nom</th><th>Identifiant</th><th>Fonction</th><th>Statut</th><th></th></tr></thead>
            <tbody>
              {ms?.map((m) => (
                <tr key={m.id}>
                  <td>{name.get(m.user_id) || "—"}{m.user_id === user.id && <span className="text-xs text-slate-400"> (vous)</span>}</td>
                  <td className="whitespace-nowrap tabular-nums">{m.login_no ?? "—"}</td>
                  <td>{m.staff_title ?? "—"}</td>
                  <td>{m.active ? <Badge tone="green">actif</Badge> : <Badge tone="red">désactivé</Badge>}</td>
                  <td className="text-right">{m.user_id !== user.id && (
                    <ConfirmAction action={setMembershipActive} label={m.active ? "Désactiver" : "Réactiver"}
                      className={m.active ? "btn-danger btn-sm" : "btn-secondary btn-sm"} hidden={{ id: m.id, active: String(!m.active) }} />
                  )}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="card">
          <h2 className="mb-3 font-semibold text-navy">Ajouter un membre</h2>
          <Form action={addStaff} className="space-y-3" resetOnSuccess>
            <CivilityField /><Field name="full_name" label="Prénom et nom" required />
            <Field name="email" label="E-mail de contact" type="email" required hint="Pour le mot de passe oublié. La connexion se fait avec l'identifiant créé." />
            <Field name="staff_title" label="Fonction" required>
              <select id="f-staff_title" name="staff_title" className="input" defaultValue="">
                <option value="">— Choisir —</option>{TITLES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </Field>
            <Submit>Créer l&apos;accès</Submit>
          </Form>
        </section>
      </div>
    </>
  );
}
