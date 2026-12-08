import { respondTicket } from "@/app/super-admin/actions";
import { Field, Form, Submit } from "@/components/form";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Assistance" };
const ST = { ouvert: ["Ouvert", "amber"], en_cours: ["En cours", "sky"], resolu: ["Résolu", "green"] } as const;

export default async function Support() {
  const { supabase } = await requireSuperAdmin();
  const { data } = await supabase.from("support_tickets").select("*, schools(name)").order("status").order("created_at", { ascending: false });
  return (
    <>
      <PageHeader title="Assistance" subtitle="Tickets envoyés par les établissements depuis leur espace." />
      {!data?.length ? <Empty>Aucun ticket.</Empty> : (
        <div className="space-y-4">
          {data.map((t) => {
            const [label, tone] = ST[t.status as keyof typeof ST];
            return (
              <section key={t.id} className="card">
                <div className="flex flex-wrap justify-between gap-2">
                  <div><p className="font-semibold text-navy">{t.subject}</p><p className="text-xs text-slate-500">{(t.schools as { name: string }).name} · {fmtDateTime(t.created_at)} · priorité {t.priority}</p></div>
                  <Badge tone={tone}>{label}</Badge>
                </div>
                <p className="mt-3 text-sm whitespace-pre-line">{t.message}</p>
                <Form action={respondTicket} className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4">
                  <input type="hidden" name="id" value={t.id} />
                  <Field name="response" label="Réponse à l'établissement" className="sm:col-span-3">
                    <textarea id={`r-${t.id}`} name="response" rows={2} defaultValue={t.response ?? ""} className="input" />
                  </Field>
                  <div className="space-y-2">
                    <select name="status" defaultValue={t.status} className="input" aria-label="Statut">
                      <option value="ouvert">Ouvert</option><option value="en_cours">En cours</option><option value="resolu">Résolu</option>
                    </select>
                    <Submit className="btn-secondary btn-sm w-full">Enregistrer</Submit>
                  </div>
                </Form>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
