import { allRows } from "@/lib/all-rows";
import { createWork, deleteWork } from "@/app/actions/distance";
import { SectionTitle, WORK_SELECT, WorkCard } from "@/components/distance";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { Badge, Empty, PageHeader } from "@/components/ui";
import type { WorkRow } from "@/lib/distance";
import { teacherContext } from "../distance-data";

export const metadata = { title: "Travail à distance" };

export default async function TeacherRemoteWork() {
  const { supabase, me, options } = await teacherContext();
  if (!me) return <Empty>Votre fiche enseignant n&apos;est pas encore reliée à votre compte.</Empty>;
  const { data } = await supabase.from("assignments").select(WORK_SELECT).eq("teacher_id", me.id).order("created_at", { ascending: false }).limit(100);
  const rows = (data ?? []) as unknown as WorkRow[];
  const ids = rows.map((r) => r.id);
  const subs = await allRows<{ assignment_id: string; feedback: string | null }>((a, b) => supabase.from("submissions").select("assignment_id, feedback").in("assignment_id", ids).order("id").range(a, b));
  const count = new Map<string, { n: number; todo: number }>();
  for (const s of subs) {
    const c = count.get(s.assignment_id) ?? { n: 0, todo: 0 };
    c.n++; if (!s.feedback) c.todo++;
    count.set(s.assignment_id, c);
  }
  const devoirs = rows.filter((r) => r.kind === "devoir"), ressources = rows.filter((r) => r.kind === "ressource");

  return (
    <>
      <PageHeader title="Travail à distance" subtitle="Ressources de cours et devoirs : les élèves rendent leur travail en ligne, vous le corrigez ici." />
      <section className="card">
        <h2 className="mb-4 font-semibold text-navy">Publier pour une classe</h2>
        {!options.length ? <Empty>Aucune classe ne vous est attribuée pour le moment.</Empty> : (
          <Form action={createWork} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" resetOnSuccess>
            <Field name="kind" label="Type">
              <select id="f-kind" name="kind" className="input" defaultValue="devoir">
                <option value="devoir">Devoir à rendre</option>
                <option value="ressource">Ressource (cours, document, vidéo)</option>
              </select>
            </Field>
            <Field name="class_subject" label="Classe et matière" required>
              <select id="f-class_subject" name="class_subject" className="input" defaultValue="">
                <option value="" disabled>Choisir…</option>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </Field>
            <Field name="title" label="Titre" required placeholder="ex. Exercices sur les suites" className="lg:col-span-2" />
            <div className="sm:col-span-2 lg:col-span-4">
              <label htmlFor="f-body" className="label">Consignes ou contenu</label>
              <textarea id="f-body" name="body" rows={4} className="input" placeholder="Expliquez ce que les élèves doivent lire ou faire." />
            </div>
            <Field name="link_url" label="Lien (document, vidéo, Google Drive…)" placeholder="https://…" className="lg:col-span-2" />
            <Field name="due_date" label="À rendre avant le (devoir)" type="date" />
            <Field name="due_time" label="Heure limite" type="time" defaultValue="23:59" />
            <div className="lg:col-span-4"><Submit>Publier</Submit></div>
          </Form>
        )}
      </section>

      <SectionTitle count={devoirs.length}>Devoirs</SectionTitle>
      {!devoirs.length ? <Empty>Aucun devoir publié.</Empty> : (
        <ul className="space-y-3">
          {devoirs.map((w) => {
            const c = count.get(w.id);
            return (
              <WorkCard key={w.id} w={w} href={`/enseignant/travail-a-distance/${w.id}`}
                action={<>
                  <Badge tone="sky">{c?.n ?? 0} rendu(s)</Badge>
                  {!!c?.todo && <Badge tone="amber">{c.todo} à corriger</Badge>}
                </>} />
            );
          })}
        </ul>
      )}
      <SectionTitle count={ressources.length}>Ressources</SectionTitle>
      {!ressources.length ? <Empty>Aucune ressource publiée.</Empty> : (
        <ul className="space-y-3">
          {ressources.map((w) => (
            <WorkCard key={w.id} w={w} action={<ConfirmAction action={deleteWork} label="Supprimer" confirmLabel="Confirmer" hidden={{ id: w.id }} />} />
          ))}
        </ul>
      )}
    </>
  );
}
