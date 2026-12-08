import { createTicket } from "@/app/admin/onboarding-actions";
import { Field, Form, Submit } from "@/components/form";
import { Badge, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Assistance" };
const ST = { ouvert: ["Ouvert", "amber"], en_cours: ["En cours", "sky"], resolu: ["Résolu", "green"] } as const;

export default async function Help() {
  const { supabase, schoolId } = await requireRole("admin");
  const { data } = await supabase.from("support_tickets").select("*").eq("school_id", schoolId).order("created_at", { ascending: false });
  return (
    <>
      <PageHeader title="Assistance ÉcoleConnect" subtitle="Une question, un problème ? L'équipe ÉcoleConnect vous répond ici." />
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card">
          <Form action={createTicket} className="space-y-3" resetOnSuccess>
            <Field name="subject" label="Objet" required />
            <Field name="priority" label="Priorité">
              <select id="f-priority" name="priority" className="input" defaultValue="normale"><option value="basse">Basse</option><option value="normale">Normale</option><option value="urgente">Urgente</option></select>
            </Field>
            <Field name="message" label="Message" required><textarea id="f-message" name="message" rows={5} className="input" /></Field>
            <Submit>Envoyer</Submit>
          </Form>
        </section>
        <section className="space-y-3 lg:col-span-2">
          {data?.map((t) => {
            const [label, tone] = ST[t.status as keyof typeof ST];
            return (
              <div key={t.id} className="card">
                <div className="flex justify-between gap-2"><p className="font-semibold text-navy">{t.subject}</p><Badge tone={tone}>{label}</Badge></div>
                <p className="text-xs text-slate-400">{fmtDateTime(t.created_at)}</p>
                <p className="mt-2 text-sm whitespace-pre-line">{t.message}</p>
                {t.response && <p className="mt-3 rounded-lg bg-sky-100 p-3 text-sm"><strong>Réponse ÉcoleConnect :</strong> {t.response}</p>}
              </div>
            );
          })}
          {!data?.length && <p className="text-sm text-slate-500">Aucune demande pour le moment.</p>}
        </section>
      </div>
    </>
  );
}
