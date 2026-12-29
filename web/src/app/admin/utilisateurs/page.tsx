import { addStaff, setMembershipActive, setStaffRole } from "@/app/admin/actions";
import { ConfirmAction, Form, Submit } from "@/components/form";
import { AccessSelect, StaffFields } from "@/components/staff-fields";
import { Badge, PageHeader } from "@/components/ui";
import { adapt } from "@/lib/terms";
import { requireRole } from "@/lib/auth";
import { STAFF_LABEL, STAFF_ROLES, type StaffRole } from "@/lib/staff";

export const metadata = { title: "Équipe administrative" };

export default async function Staff() {
  const { supabase, schoolId, user, active } = await requireRole("admin", ["direction"]);
  const { data: ms } = await supabase.from("memberships").select("*").eq("school_id", schoolId).eq("role", "admin").order("created_at");
  const ids = (ms ?? []).map((m) => m.user_id);
  const { data: profiles } = await supabase.from("profiles").select("id, full_name").in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
  const name = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
  return (
    <>
      <PageHeader title="Équipe administrative" subtitle="Qui travaille dans l'établissement, et ce que chaque personne peut faire." />
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card overflow-x-auto p-0 lg:col-span-2">
          <table className="table">
            <thead><tr><th>Nom</th><th>Identifiant</th><th>Fonction</th><th>Accès</th><th>Statut</th><th></th></tr></thead>
            <tbody>
              {ms?.map((m) => (
                <tr key={m.id}>
                  <td>{name.get(m.user_id) || "—"}{m.user_id === user.id && <span className="text-xs text-slate-400"> (vous)</span>}</td>
                  <td className="whitespace-nowrap tabular-nums">{m.login_no ?? "—"}</td>
                  <td>{m.staff_title ?? "—"}</td>
                  <td>{m.user_id === user.id ? STAFF_LABEL[m.staff_role as StaffRole] : (
                    <Form action={setStaffRole} className="flex min-w-64 flex-wrap items-center gap-2">
                      <input type="hidden" name="id" value={m.id} />
                      <AccessSelect id={`a-${m.id}`} value={m.staff_role} /><Submit className="btn-secondary btn-sm">Changer</Submit>
                    </Form>
                  )}</td>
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
            <StaffFields />
            <Submit>Créer l&apos;accès</Submit>
          </Form>
          <dl className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-sm">
            {STAFF_ROLES.map((r) => <div key={r.key}><dt className="font-semibold text-navy">{r.label}</dt><dd className="text-slate-600">{adapt(r.can, active.school_type)}</dd></div>)}
          </dl>
        </section>
      </div>
    </>
  );
}
