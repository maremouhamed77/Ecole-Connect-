import Link from "next/link";
import { notFound } from "next/navigation";
import { SESSION_SELECT, SessionCard } from "@/components/distance";
import { Badge, PageHeader } from "@/components/ui";
import { fmtShort, type SessionRow } from "@/lib/distance";
import { teacherContext } from "../../distance-data";

export const metadata = { title: "Présence au cours en ligne" };

export default async function SessionPresence({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me } = await teacherContext();
  if (!me) notFound();
  const { data } = await supabase.from("online_sessions").select(SESSION_SELECT).eq("id", id).eq("teacher_id", me.id).maybeSingle();
  if (!data) notFound();
  const s = data as unknown as SessionRow;
  const [{ data: enr }, { data: joins }] = await Promise.all([
    supabase.from("enrollments").select("students(id, first_name, last_name, matricule)").eq("class_id", s.class_id).eq("status", "actif"),
    supabase.from("session_joins").select("student_id, joined_at").eq("session_id", id),
  ]);
  const joined = new Map((joins ?? []).map((j) => [j.student_id, j.joined_at as string]));
  const students = ((enr ?? []).map((e) => e.students) as unknown as { id: string; first_name: string; last_name: string; matricule: string }[])
    .sort((a, b) => a.last_name.localeCompare(b.last_name));
  return (
    <>
      <Link href="/enseignant/cours-en-ligne" className="link text-sm">← Cours en ligne</Link>
      <PageHeader title="Présence en ligne" subtitle={`${joined.size} présent(s) sur ${students.length} élèves`} />
      <ul><SessionCard s={s} /></ul>
      <div className="card mt-4 overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>Élève</th><th>Matricule</th><th>Présence</th><th>Arrivée</th></tr></thead>
          <tbody>
            {students.map((st) => (
              <tr key={st.id}>
                <td className="font-medium">{st.last_name.toUpperCase()} {st.first_name}</td>
                <td className="font-mono text-xs">{st.matricule}</td>
                <td>{joined.has(st.id) ? <Badge tone="green">Présent(e)</Badge> : <Badge tone="red">Absent(e)</Badge>}</td>
                <td className="text-sm text-slate-500">{joined.has(st.id) ? fmtShort(joined.get(st.id)!) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-slate-500">La présence est enregistrée quand l&apos;élève clique sur « Rejoindre le cours » depuis son espace.</p>
    </>
  );
}
