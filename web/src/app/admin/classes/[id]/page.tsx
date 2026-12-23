import { DelegatesBox } from "@/components/delegates-box";
import Link from "next/link";
import { notFound } from "next/navigation";
import { removeClassSubject, saveClass, saveClassSubject, setClassArchived } from "@/app/admin/actions";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { Badge, PageHeader } from "@/components/ui";
import { familyLogins } from "@/lib/accounts";
import { requireRole } from "@/lib/auth";
import { etape } from "@/lib/etapes";

export default async function ClassPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, schoolId, active } = await requireRole("admin");
  const { data: c } = await supabase.from("classes").select("*, academic_years(label), levels(name), series(code)").eq("id", id).eq("school_id", schoolId).maybeSingle();
  if (!c) notFound();
  const [{ data: cs }, { data: subjects }, { data: teachers }, { data: enr }, { data: levels }, { data: series }] = await Promise.all([
    supabase.from("class_subjects").select("*, subjects(name, code), teachers(first_name, last_name)").eq("class_id", id),
    supabase.from("subjects").select("id, name, code").eq("school_id", schoolId).eq("archived", false).order("name"),
    supabase.from("teachers").select("id, first_name, last_name, specialty").eq("school_id", schoolId).eq("status", "actif").order("last_name"),
    supabase.from("enrollments").select("students(id, matricule, first_name, last_name, gender)").eq("class_id", id).eq("status", "actif"),
    supabase.from("levels").select("*").eq("school_id", schoolId).order("sort_order"),
    supabase.from("series").select("*").eq("school_id", schoolId).order("code"),
  ]);
  type CS = { id: string; subject_id: string; teacher_id: string | null; coefficient: number; weekly_hours: number | null; subjects: { name: string; code: string }; teachers: { first_name: string; last_name: string } | null };
  const rows = ((cs ?? []) as CS[]).sort((a, b) => b.coefficient - a.coefficient || a.subjects.name.localeCompare(b.subjects.name));
  const students = ((enr ?? []).map((e) => e.students) as unknown as { id: string; matricule: string; first_name: string; last_name: string; gender: string | null }[])
    .sort((a, b) => a.last_name.localeCompare(b.last_name));
  const logins = await familyLogins(supabase, schoolId, students.map((s) => s.id));
  const totalCoef = rows.reduce((a, r) => a + Number(r.coefficient), 0);
  const freeSubjects = (subjects ?? []).filter((s) => !rows.some((r) => r.subject_id === s.id));
  const girls = students.filter((s) => s.gender === "F").length;

  return (
    <>
      <Link href="/admin/classes" className="link text-sm">← Classes</Link>
      <PageHeader title={c.name}
        subtitle={`${(c.levels as { name: string }).name}${c.series ? " · série " + (c.series as { code: string }).code : ""} · ${(c.academic_years as { label: string }).label} · ${students.length} élève(s) (${girls} filles)`}
        actions={c.archived ? <Badge tone="red">Archivée</Badge> : undefined} />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <section className="card">
            <h2 className="font-semibold text-navy">Matières, coefficients et enseignants</h2>
            <p className="mt-1 text-sm text-slate-500">Total des coefficients : <strong>{totalCoef}</strong>. Modifiez une ligne et enregistrez.</p>
            <div className="mt-3 space-y-2">
              {rows.map((r) => (
                <div key={r.id} className="flex flex-wrap items-end gap-2 rounded-lg bg-slate-50 p-2">
                  <Form action={saveClassSubject} className="flex flex-1 flex-wrap items-end gap-2">
                    <input type="hidden" name="class_id" value={id} /><input type="hidden" name="subject_id" value={r.subject_id} />
                    <Link href={`/admin/matieres/${r.subject_id}`} className="link w-40 py-2 text-sm">{r.subjects.name} <span className="font-mono text-xs text-slate-500">{r.subjects.code}</span></Link>
                    <label className="text-xs text-slate-500">Coef.<input name="coefficient" defaultValue={r.coefficient} className="input w-20" inputMode="decimal" /></label>
                    <label className="text-xs text-slate-500">H/sem.<input name="weekly_hours" defaultValue={r.weekly_hours ?? ""} className="input w-20" inputMode="decimal" /></label>
                    <label className="min-w-48 flex-1 text-xs text-slate-500">Enseignant
                      <select name="teacher_id" defaultValue={r.teacher_id ?? ""} className="input">
                        <option value="">— Non affecté —</option>
                        {teachers?.map((t) => <option key={t.id} value={t.id}>{t.last_name.toUpperCase()} {t.first_name}{t.specialty ? ` (${t.specialty})` : ""}</option>)}
                      </select>
                    </label>
                    <Submit className="btn-secondary btn-sm">Enregistrer</Submit>
                  </Form>
                  <ConfirmAction action={removeClassSubject} label="Retirer" hidden={{ id: r.id, class_id: id }} />
                </div>
              ))}
              {!rows.length && <p className="text-sm text-slate-500">Aucune matière pour cette classe.</p>}
            </div>
            <Form action={saveClassSubject} className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4 sm:items-end" resetOnSuccess>
              <input type="hidden" name="class_id" value={id} />
              <Field name="subject_id" label="Ajouter une matière" missing={etape("matieres", subjects)}>
                <select id="f-subject_id" name="subject_id" className="input" defaultValue="">
                  <option value="">{!subjects?.length ? "Aucune matière" : freeSubjects.length ? "— Choisir —" : "Toutes sont déjà ajoutées"}</option>
                  {freeSubjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </Field>
              <Field name="coefficient" label="Coefficient" defaultValue="1" />
              <Field name="teacher_id" label="Enseignant" missing={etape("enseignants", teachers)}>
                <select id="f-teacher_id" name="teacher_id" className="input" defaultValue="">
                  <option value="">{teachers?.length ? "— Plus tard —" : "Aucun enseignant"}</option>
                  {teachers?.map((t) => <option key={t.id} value={t.id}>{t.last_name.toUpperCase()} {t.first_name}</option>)}
                </select>
              </Field>
              <div className="flex items-end"><Submit>Ajouter</Submit></div>
            </Form>
          </section>

          <section className="card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-navy">Liste des élèves</h2>
              <div className="flex flex-wrap gap-2">
                <a href={`/admin/eleves/export?classe=${id}`} className="btn-secondary btn-sm">Exporter (Excel)</a>
                {!c.archived && <Link href={`/admin/eleves/nouveau?classe=${id}`} className="btn-primary btn-sm">+ Ajouter</Link>}
              </div>
            </div>
            <div className="overflow-x-auto"><table className="table mt-3">
              <thead><tr><th>#</th><th>Identifiant</th><th>Nom et prénom</th><th>Sexe</th></tr></thead>
              <tbody>
                {students.map((s, i) => (
                  <tr key={s.id}><td>{i + 1}</td><td className="whitespace-nowrap font-mono text-xs">{logins.get(s.id)?.student ?? s.matricule}</td>
                    <td><Link href={`/admin/eleves/${s.id}`} className="link">{s.last_name.toUpperCase()} {s.first_name}</Link></td><td>{s.gender ?? "—"}</td></tr>
                ))}
                {!students.length && <tr><td colSpan={4} className="text-slate-500">Aucun élève. Ajoutez-les ici un par un, ou par import Excel depuis la page Élèves.</td></tr>}
              </tbody>
            </table></div>
          </section>
        </div>
        <div className="space-y-6">
          <section className="card">
            <h2 className="mb-3 font-semibold text-navy">Modifier la classe</h2>
            <Form action={saveClass} className="space-y-3">
              <input type="hidden" name="id" value={id} />
              <Field name="name" label="Nom" required defaultValue={c.name} />
              <Field name="level_id" label="Niveau" required>
                <select id="f-level_id" name="level_id" className="input" defaultValue={c.level_id}>
                  {levels?.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </Field>
              <Field name="series_id" label="Série">
                <select id="f-series_id" name="series_id" className="input" defaultValue={c.series_id ?? ""}>
                  <option value="">Aucune</option>{series?.map((s) => <option key={s.id} value={s.id}>{s.code}</option>)}
                </select>
              </Field>
              <Field name="room" label="Salle" defaultValue={c.room} />
              <Field name="capacity" label="Effectif maximum" type="number" defaultValue={c.capacity} />
              <Submit>Enregistrer</Submit>
            </Form>
          </section>
          <section className="card">
            {c.archived
              ? <ConfirmAction action={setClassArchived} label="Réactiver la classe" className="btn-secondary btn-sm" hidden={{ id, archived: "false" }} />
              : <ConfirmAction action={setClassArchived} label="Archiver la classe" hidden={{ id, archived: "true" }} />}
          </section>
        </div>
      </div>
      <DelegatesBox supabase={supabase} classId={id} students={students} schoolType={active.school_type} />
    </>
  );
}
