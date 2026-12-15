import { hello } from "@/lib/civilite";
import Link from "next/link";
import { Empty, PageHeader, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "Tableau de bord enseignant" };

export default async function TeacherHome() {
  const { supabase, schoolId, user } = await requireRole("teacher");
  const { data: me } = await supabase.from("teachers").select("id, first_name, last_name, gender, specialty").eq("school_id", schoolId).eq("user_id", user.id).maybeSingle();
  if (!me) return <Empty>Votre fiche enseignant n&apos;est pas encore reliée à votre compte. Contactez l&apos;administration.</Empty>;
  const { data: cs } = await supabase.from("class_subjects").select("id, coefficient, weekly_hours, class_id, classes(name, room), subjects(name)").eq("teacher_id", me.id);
  const { data: counts } = await supabase.from("class_overview").select("id, student_count").in("id", (cs ?? []).map((c) => c.class_id));
  const n = new Map((counts ?? []).map((c) => [c.id, Number(c.student_count)]));
  const classIds = [...new Set((cs ?? []).map((c) => c.class_id))];
  const subjects = [...new Set((cs ?? []).map((c) => (c.subjects as unknown as { name: string }).name))];
  const totalStudents = classIds.reduce((a, id) => a + (n.get(id) ?? 0), 0);
  const { data: slots } = await supabase.from("timetable_slots").select("starts, ends").eq("teacher_id", me.id);
  const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const hours = Math.round((slots ?? []).reduce((a, x) => a + mins(x.ends) - mins(x.starts), 0) / 60) || (cs ?? []).reduce((a, c) => a + Number(c.weekly_hours ?? 0), 0);

  return (
    <>
      <PageHeader title={hello(me.gender, me.last_name)} subtitle={me.specialty ?? undefined} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Mes classes" value={classIds.length} href="#mes-classes" />
        <Stat label="Mes élèves" value={totalStudents} tone="sky" href="/enseignant/appel" hint="Faire l'appel" />
        <Stat label="Matières enseignées" value={subjects.length} hint={subjects.join(", ")} href="/enseignant/notes" />
        <Stat label="Heures / semaine" value={hours || "—"} href="/enseignant/emploi-du-temps" hint="Voir mon emploi du temps" />
      </div>
      <h2 id="mes-classes" className="mt-8 mb-3 scroll-mt-24 font-semibold text-navy">Mes classes et matières</h2>
      {!cs?.length ? <Empty>Aucune classe ne vous est encore attribuée.</Empty> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cs.map((c) => {
            const cl = c.classes as unknown as { name: string; room: string | null };
            return (
              <Link key={c.id} href={`/enseignant/classes/${c.class_id}`} className="card transition hover:ring-navy-600">
                <p className="text-lg font-bold text-navy">{cl.name}</p>
                <p className="text-sm text-slate-600">{(c.subjects as unknown as { name: string }).name} · coefficient {c.coefficient}</p>
                <p className="mt-3 text-sm text-slate-500">{n.get(c.class_id) ?? 0} élèves{cl.room ? ` · ${cl.room}` : ""}</p>
              </Link>
            );
          })}
        </div>
      )}
      <div className="mt-8 card text-sm text-slate-600">
        <strong className="text-navy">À faire aujourd&apos;hui :</strong> <Link href="/enseignant/appel" className="link">faire l&apos;appel</Link>,{" "}
        <Link href="/enseignant/notes" className="link">saisir des notes</Link>, <Link href="/enseignant/cours-en-ligne" className="link">ouvrir un cours en ligne</Link> ou{" "}
        <Link href="/enseignant/travail-a-distance" className="link">publier un travail</Link>.
      </div>
    </>
  );
}
