import Link from "next/link";
import { notFound } from "next/navigation";
import { removeClassSubject, saveClassSubject, saveSubject, setSubjectArchived } from "@/app/admin/actions";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { History } from "@/components/history";
import { Badge, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { etape } from "@/lib/etapes";
import { classOptions, currentYear } from "@/lib/school";
import { fmtNum } from "@/lib/scolarite";

export const metadata = { title: "Fiche matière" };

type Teacher = { id: string; first_name: string; last_name: string; specialty: string | null; status: string };
type Row = { id: string; class_id: string; teacher_id: string | null; coefficient: number; weekly_hours: number | null; teachers: Teacher | null };
const nameOf = (t: Pick<Teacher, "first_name" | "last_name">) => `${t.first_name} ${t.last_name.toUpperCase()}`;

export default async function SubjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, schoolId } = await requireRole("admin");
  const { data: s } = await supabase.from("subjects").select("id, code, name, archived").eq("id", id).eq("school_id", schoolId).maybeSingle();
  if (!s) notFound();
  const year = await currentYear(supabase, schoolId);
  const [classes, { data: cs }, { data: staff }] = await Promise.all([
    year ? classOptions(supabase, schoolId, year.id) : Promise.resolve([]),
    supabase.from("class_subjects").select("id, class_id, teacher_id, coefficient, weekly_hours, teachers(id, first_name, last_name, specialty, status)").eq("subject_id", id).eq("school_id", schoolId),
    supabase.from("teachers").select("id, first_name, last_name, specialty").eq("school_id", schoolId).eq("status", "actif").order("last_name"),
  ]);
  // Classes de l'année en cours, dans l'ordre des niveaux
  const all = (cs ?? []) as unknown as Row[];
  const rows = classes.flatMap((c) => all.filter((r) => r.class_id === c.id).map((r) => ({ ...r, className: c.name })));
  const free = classes.filter((c) => !rows.some((r) => r.class_id === c.id)), without = rows.filter((r) => !r.teacher_id);
  const teachers = [...new Map(rows.filter((r) => r.teachers).map((r) => [r.teacher_id, r.teachers!])).values()].sort((a, b) => a.last_name.localeCompare(b.last_name));
  const hours = (list: Row[]) => list.reduce((t, r) => t + Number(r.weekly_hours ?? 0), 0);
  // Un professeur archivé encore affecté reste proposé sur sa ligne, sinon « Enregistrer » le retirerait en silence.
  const options = (r?: Row) => (
    <>
      <option value="">— Non affecté —</option>
      {r?.teachers && r.teachers.status !== "actif" && <option value={r.teachers.id}>{nameOf(r.teachers)} (archivé)</option>}
      {staff?.map((t) => <option key={t.id} value={t.id}>{t.last_name.toUpperCase()} {t.first_name}{t.specialty ? ` (${t.specialty})` : ""}</option>)}
    </>
  );

  return (
    <>
      <Link href="/admin/matieres" className="link text-sm">← Matières</Link>
      <PageHeader title={s.name} subtitle={`Code ${s.code} · ${rows.length} classe${rows.length > 1 ? "s" : ""} · ${teachers.length} professeur${teachers.length > 1 ? "s" : ""}${year ? ` · ${year.label}` : ""}`}
        actions={s.archived ? <Badge tone="red">Archivée</Badge> : <Badge tone="green">Active</Badge>} />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-6 xl:col-span-2">
          <section className="card" aria-labelledby="professeurs">
            <h2 id="professeurs" className="font-semibold text-navy">Professeurs affectés</h2>
            {!teachers.length ? <p className="mt-3 text-sm text-slate-500">Aucun professeur pour le moment. {staff?.length ? "Choisissez-en un pour chaque classe ci-dessous." : <Link href="/admin/enseignants/nouveau" className="link">Ajoutez d&apos;abord vos enseignants</Link>}</p> : (
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {teachers.map((t) => {
                  const mine = rows.filter((r) => r.teacher_id === t.id), h = hours(mine);
                  return (
                    <li key={t.id} className="rounded-xl bg-slate-50 p-3 text-sm">
                      <p className="flex flex-wrap items-center gap-2"><Link href={`/admin/enseignants/${t.id}`} className="link font-semibold">{nameOf(t)}</Link>{t.status !== "actif" && <Badge tone="red">Archivé</Badge>}</p>
                      {t.specialty && <p className="text-xs text-slate-500">{t.specialty}</p>}
                      <p className="mt-1 text-slate-600">{mine.map((r) => r.className).join(", ")}</p>
                      {h > 0 && <p className="text-xs text-slate-500">{fmtNum(h, 1)} h par semaine</p>}
                    </li>
                  );
                })}
              </ul>
            )}
            {without.length > 0 && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Sans professeur : {without.map((r) => r.className).join(", ")}.</p>}
          </section>

          <section className="card">
            <h2 className="font-semibold text-navy">Classes, coefficients et professeurs</h2>
            <div className="mt-3 space-y-2">
              {rows.map((r) => (
                <div key={r.id} className="flex flex-wrap items-end gap-2 rounded-lg bg-slate-50 p-2">
                  <Form action={saveClassSubject} className="flex flex-1 flex-wrap items-end gap-2">
                    <input type="hidden" name="class_id" value={r.class_id} /><input type="hidden" name="subject_id" value={id} />
                    <Link href={`/admin/classes/${r.class_id}`} className="link w-20 py-2 text-sm">{r.className}</Link>
                    <label className="text-xs text-slate-500">Coef.<input name="coefficient" defaultValue={r.coefficient} className="input w-16" inputMode="decimal" /></label>
                    <label className="text-xs text-slate-500">H/sem.<input name="weekly_hours" defaultValue={r.weekly_hours ?? ""} className="input w-16" inputMode="decimal" /></label>
                    <label className="min-w-40 flex-1 text-xs text-slate-500">Professeur
                      <select name="teacher_id" defaultValue={r.teacher_id ?? ""} className="input">{options(r)}</select>
                    </label>
                    <Submit className="btn-secondary btn-sm">Enregistrer</Submit>
                  </Form>
                  <ConfirmAction action={removeClassSubject} label="Retirer" hidden={{ id: r.id, class_id: r.class_id }} />
                </div>
              ))}
              {!rows.length && <p className="text-sm text-slate-500">Cette matière n&apos;est enseignée dans aucune classe cette année.</p>}
            </div>
            {!classes.length ? <p className="mt-3 text-sm text-slate-500"><Link href="/admin/classes" className="link">Créer mes classes</Link></p> : !s.archived && free.length > 0 && (
              <Form action={saveClassSubject} className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4" resetOnSuccess>
                <input type="hidden" name="subject_id" value={id} />
                <Field name="class_id" label="Ajouter à une classe">
                  <select id="f-class_id" name="class_id" className="input" defaultValue="">
                    <option value="">— Choisir —</option>{free.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </Field>
                <Field name="coefficient" label="Coefficient" defaultValue="1" />
                <Field name="teacher_id" label="Professeur" missing={etape("enseignants", staff)}><select id="f-teacher_id" name="teacher_id" className="input" defaultValue="">{options()}</select></Field>
                <div className="flex items-end"><Submit>Ajouter</Submit></div>
              </Form>
            )}
          </section>
        </div>

        <div className="min-w-0 space-y-6">
          <section className="card">
            <h2 className="mb-3 font-semibold text-navy">Nom et code</h2>
            <Form action={saveSubject} className="space-y-3">
              <input type="hidden" name="id" value={id} />
              <Field name="name" label="Nom" required defaultValue={s.name} />
              <Field name="code" label="Code" defaultValue={s.code} hint="C'est lui qui représente la matière sur la fiche des élèves." />
              <Submit>Enregistrer</Submit>
            </Form>
          </section>
          <section className="card space-y-2">
            <h2 className="font-semibold text-navy">Statut</h2>
            <ConfirmAction action={setSubjectArchived} label={s.archived ? "Réactiver" : "Archiver"} className={s.archived ? "btn-secondary btn-sm" : "btn-danger btn-sm"} hidden={{ id, archived: String(!s.archived) }} />
            <p className="text-xs text-slate-500">Une matière archivée n&apos;est plus proposée aux classes. Les notes déjà saisies restent.</p>
          </section>
          <History supabase={supabase} entityId={id} />
        </div>
      </div>
    </>
  );
}
