import { WeekGrid } from "@/components/scolarite";
import { Empty, PageHeader } from "@/components/ui";
import { SLOT_SELECT, type Slot } from "@/lib/scolarite";
import { teacherContext } from "../distance-data";

export const metadata = { title: "Emploi du temps" };

export default async function TeacherTimetable() {
  const { supabase, me } = await teacherContext();
  if (!me) return <Empty>Votre fiche enseignant n&apos;est pas encore reliée à votre compte.</Empty>;
  const { data } = await supabase.from("timetable_slots").select(SLOT_SELECT).eq("teacher_id", me.id).order("weekday").order("starts");
  return (
    <>
      <PageHeader title="Mon emploi du temps" subtitle="Semaine type, saisie par l'administration." />
      <WeekGrid slots={(data ?? []) as unknown as Slot[]} showClass />
    </>
  );
}
