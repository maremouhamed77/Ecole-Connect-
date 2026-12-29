import Link from "next/link";
import { addSlot, deleteSlot } from "@/app/actions/scolarite";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { WeekGrid } from "@/components/scolarite";
import { Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { ATTENDANCE_STAFF, OFFICE } from "@/lib/staff";
import { SLOT_SELECT, WEEKDAYS, type Slot } from "@/lib/scolarite";
import { currentClasses } from "@/lib/school";
import { adapt } from "@/lib/terms";

export const metadata = { title: "Emplois du temps" };

export default async function AdminTimetable({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, schoolId, active } = await requireRole("admin", ATTENDANCE_STAFF);
  const tr = (x: string) => adapt(x, active.school_type);
  const canEdit = OFFICE.includes(active.staff_role!);
  const classes = await currentClasses(supabase, schoolId);
  if (!classes.length) return (<><PageHeader title="Emplois du temps" /><Empty>Créez d&apos;abord vos classes de l&apos;année en cours. <Link href="/admin/classes" className="link">Créer mes classes</Link></Empty></>);
  const classId = classes.some((c) => c.id === sp.classe) ? sp.classe! : classes[0].id;
  const [{ data: sl }, { data: cs }, { data: teachers }] = await Promise.all([
    supabase.from("timetable_slots").select(SLOT_SELECT).eq("class_id", classId).order("weekday").order("starts"),
    supabase.from("class_subjects").select("subject_id, subjects(name), teachers(first_name, last_name)").eq("class_id", classId),
    supabase.from("teachers").select("id, first_name, last_name").eq("school_id", schoolId).eq("status", "actif").order("last_name"),
  ]);
  const subjects = ((cs ?? []) as unknown as { subject_id: string; subjects: { name: string }; teachers: { first_name: string; last_name: string } | null }[])
    .sort((a, b) => a.subjects.name.localeCompare(b.subjects.name));
  const slots = (sl ?? []) as unknown as Slot[];
  const hours = slots.reduce((t, s) => t + (Date.parse(`2000-01-01T${s.ends}`) - Date.parse(`2000-01-01T${s.starts}`)) / 36e5, 0);

  return (
    <>
      <PageHeader title="Emplois du temps" subtitle={tr("Semaine type de chaque classe : élèves, parents/tuteurs et enseignants la voient dans leur espace.")} />
      <form method="get" className="mb-5 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="classe" className="label">Classe</label>
          <select id="classe" name="classe" defaultValue={classId} className="input min-w-48">
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <button className="btn-secondary">Afficher</button>
        <p className="text-sm text-slate-500">{slots.length} cours · {hours.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} h par semaine</p>
      </form>

      {canEdit && <section className="card mb-6">
        <h2 className="mb-4 font-semibold text-navy">Ajouter un cours</h2>
        {!subjects.length ? <Empty>Cette classe n&apos;a pas encore de matière. Ajoutez-en sur sa fiche. <Link href={`/admin/classes/${classId}`} className="link">Ouvrir la fiche de la classe</Link></Empty> : (
          <Form action={addSlot} className="grid gap-4 sm:grid-cols-3 lg:grid-cols-7" resetOnSuccess>
            <input type="hidden" name="class_id" value={classId} />
            <Field name="subject_id" label="Matière" required className="lg:col-span-2">
              <select id="f-subject_id" name="subject_id" className="input" defaultValue="">
                <option value="" disabled>Choisir…</option>
                {subjects.map((s) => <option key={s.subject_id} value={s.subject_id}>{s.subjects.name}{s.teachers ? ` (${s.teachers.last_name})` : ""}</option>)}
              </select>
            </Field>
            <Field name="weekday" label="Jour" required>
              <select id="f-weekday" name="weekday" className="input" defaultValue="1">
                {[1, 2, 3, 4, 5, 6].map((d) => <option key={d} value={d}>{WEEKDAYS[d]}</option>)}
              </select>
            </Field>
            <Field name="starts" label="Début" type="time" required defaultValue="08:00" />
            <Field name="ends" label="Fin" type="time" required defaultValue="10:00" />
            <Field name="room" label="Salle" placeholder="ex. 12" />
            <Field name="teacher_id" label="Enseignant">
              <select id="f-teacher_id" name="teacher_id" className="input" defaultValue="">
                <option value="">Celui de la matière</option>
                {(teachers ?? []).map((t) => <option key={t.id} value={t.id}>{t.last_name.toUpperCase()} {t.first_name}</option>)}
              </select>
            </Field>
            <div className="lg:col-span-7"><Submit>Ajouter</Submit></div>
          </Form>
        )}
      </section>}

      <WeekGrid slots={slots} action={!canEdit ? undefined : (s) => <ConfirmAction action={deleteSlot} hidden={{ id: s.id }} label="Retirer" confirmLabel="Retirer ce cours" className="btn-danger btn-sm" />} />
    </>
  );
}
