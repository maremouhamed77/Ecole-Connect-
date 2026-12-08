import { saveSubject, setSubjectArchived } from "@/app/admin/actions";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { Badge, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "Matières" };

export default async function Subjects() {
  const { supabase, schoolId } = await requireRole("admin");
  const { data } = await supabase.from("subjects").select("*, class_subjects(id)").eq("school_id", schoolId).order("archived").order("name");
  return (
    <>
      <PageHeader title="Matières" subtitle="Les coefficients se définissent par classe (fiche de la classe)." />
      <section className="card mb-6">
        <h2 className="mb-3 font-semibold text-navy">Ajouter une matière</h2>
        <Form action={saveSubject} className="grid gap-3 sm:grid-cols-4" resetOnSuccess>
          <Field name="code" label="Code" required placeholder="ex. MATH" />
          <Field name="name" label="Nom" required placeholder="ex. Mathématiques" className="sm:col-span-2" />
          <div className="flex items-end"><Submit>Ajouter</Submit></div>
        </Form>
      </section>
      <div className="space-y-2">
        {data?.map((s) => (
          <div key={s.id} className="card flex flex-wrap items-end gap-3 py-3">
            <Form action={saveSubject} className="flex flex-1 flex-wrap items-end gap-2">
              <input type="hidden" name="id" value={s.id} />
              <input name="code" defaultValue={s.code} className="input w-28 font-mono" aria-label="Code" />
              <input name="name" defaultValue={s.name} className="input min-w-48 flex-1" aria-label="Nom" />
              <Submit className="btn-secondary btn-sm">Enregistrer</Submit>
            </Form>
            <span className="text-xs text-slate-500">{s.class_subjects.length} classe(s)</span>
            {s.archived && <Badge tone="red">archivée</Badge>}
            <ConfirmAction action={setSubjectArchived} label={s.archived ? "Réactiver" : "Archiver"}
              className={s.archived ? "btn-secondary btn-sm" : "btn-danger btn-sm"} hidden={{ id: s.id, archived: String(!s.archived) }} />
          </div>
        ))}
      </div>
    </>
  );
}
