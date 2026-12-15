import { redirect } from "next/navigation";
import { NotebookPen } from "lucide-react";
import { deleteDelegateWork, saveDelegateWork } from "@/app/actions/delegues";
import { SectionTitle, WORK_SELECT, WorkCard } from "@/components/distance";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import type { WorkRow } from "@/lib/distance";

export const metadata = { title: "Cahier de la classe" };

type CS = { class_id: string; subject_id: string; teacher_id: string | null; subjects: { name: string } | null; teachers: { first_name: string; last_name: string; gender: string | null } | null };

export default async function DelegatePage() {
  const { supabase, user } = await requireRole("student");
  const { data: ids } = await supabase.rpc("my_delegate_class_ids");
  const classIds = ((ids ?? []) as unknown as (string | { my_delegate_class_ids: string })[]).map((x) => (typeof x === "string" ? x : x.my_delegate_class_ids));
  if (!classIds.length) redirect("/eleve");

  const today = new Date().toISOString().slice(0, 10);
  const [{ data: classes }, { data: cs }, { data: works }] = await Promise.all([
    supabase.from("classes").select("id, name").in("id", classIds),
    supabase.from("class_subjects").select("class_id, subject_id, teacher_id, subjects(name), teachers(first_name, last_name, gender)").in("class_id", classIds),
    supabase.from("assignments").select(WORK_SELECT + ", created_by").in("class_id", classIds).eq("kind", "devoir").gte("due_at", today).order("due_at"),
  ]);
  const options = ((cs ?? []) as unknown as CS[]).filter((c) => c.teacher_id && c.subjects)
    .sort((a, b) => a.subjects!.name.localeCompare(b.subjects!.name));
  const className = new Map((classes ?? []).map((c) => [c.id, c.name]));
  const rows = (works ?? []) as unknown as (WorkRow & { created_by: string | null })[];
  const prof = (t: CS["teachers"]) => t ? `${t.gender === "F" ? "Mme" : "M."} ${t.last_name}` : "";

  return (
    <>
      <PageHeader title="Cahier de la classe" subtitle={`Délégué(e) de ${[...className.values()].join(", ")} · notez les devoirs donnés en classe, toute la classe les voit aussitôt`} />
      <section className="card">
        <h2 className="flex items-center gap-2 font-semibold text-navy"><NotebookPen size={18} aria-hidden /> Noter un devoir ou des exercices</h2>
        {!options.length ? <p className="mt-2 text-sm text-slate-600">Aucune matière n&apos;est encore attribuée à un enseignant dans votre classe.</p> : (
          <Form action={saveDelegateWork} className="mt-4 grid gap-3 sm:grid-cols-2" resetOnSuccess>
            <Field name="matiere" label="Matière et enseignant" className="sm:col-span-2">
              <select id="f-matiere" name="matiere" className="input" defaultValue="">
                <option value="" disabled>Choisir…</option>
                {options.map((o) => (
                  <option key={`${o.class_id}:${o.subject_id}`} value={`${o.class_id}:${o.subject_id}:${o.teacher_id}`}>
                    {o.subjects!.name} · {prof(o.teachers)}{classIds.length > 1 ? ` · ${className.get(o.class_id)}` : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Field name="title" label="Travail demandé" placeholder="ex. Exercices 3 et 4 page 112" />
            <Field name="due_date" label="Pour le"><input id="f-due_date" name="due_date" type="date" min={today} className="input" /></Field>
            <Field name="body" label="Précisions (facultatif)" className="sm:col-span-2">
              <textarea id="f-body" name="body" rows={3} className="input" placeholder="Consignes données par le professeur, pages, matériel à apporter…" />
            </Field>
            <div className="sm:col-span-2"><Submit className="btn-primary w-full sm:w-auto">Ajouter au cahier de la classe</Submit></div>
          </Form>
        )}
      </section>

      <SectionTitle count={rows.length}>Devoirs à venir</SectionTitle>
      {!rows.length ? <Empty>Aucun devoir à venir pour la classe.</Empty> : (
        <ul className="space-y-3">
          {rows.map((w) => (
            <WorkCard key={w.id} w={w} action={w.created_by === user.id
              ? <ConfirmAction action={deleteDelegateWork} label="Supprimer" confirmLabel="Confirmer" hidden={{ id: w.id }} />
              : undefined} />
          ))}
        </ul>
      )}
    </>
  );
}
