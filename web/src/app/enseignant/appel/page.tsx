import Link from "next/link";
import { saveRollCall } from "@/app/actions/scolarite";
import { Form, Submit } from "@/components/form";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { classStudents } from "@/lib/class-students";
import { todayDakar } from "@/lib/distance";
import { ATT_KIND, fmtDay, hhmm, SLOT_SELECT, type Slot } from "@/lib/scolarite";
import { teacherContext } from "../distance-data";
import { StudentNo } from "@/components/student-no";
import { adapt } from "@/lib/terms";

export const metadata = { title: "Faire l'appel" };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export default async function RollCall({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, me, options, active } = await teacherContext();
  const tr = (x: string) => adapt(x, active.school_type);
  if (!me) return <Empty>Votre fiche enseignant n&apos;est pas encore reliée à votre compte.</Empty>;
  const classes = [...new Map(options.map((o) => [o.classId, o.label.split(" · ")[0]])).entries()];
  if (!classes.length) return <Empty>Aucune classe ne vous est attribuée pour le moment.</Empty>;
  const classId = classes.some(([id]) => id === sp.classe) ? sp.classe! : classes[0][0];
  const day = sp.jour && DATE_RE.test(sp.jour) ? sp.jour : todayDakar();
  const wd = new Date(day + "T12:00:00Z").getUTCDay() || 7;
  const [students, { data: sl }, { data: rec }, { data: done }] = await Promise.all([
    classStudents(supabase, classId),
    supabase.from("timetable_slots").select(SLOT_SELECT).eq("class_id", classId).eq("weekday", wd).eq("teacher_id", me.id).order("starts"),
    supabase.from("attendance").select("id, student_id, kind, starts, ends, minutes, justified").eq("class_id", classId).eq("day", day),
    supabase.from("teaching_records").select("starts, ends, recorded_at").eq("teacher_id", me.id).eq("class_id", classId).eq("day", day).eq("source", "appel").order("starts"),
  ]);
  const slots = (sl ?? []) as unknown as Slot[];
  const chosen = slots.find((s) => s.id === sp.creneau) ?? slots[0];
  const recorded = (rec ?? []) as { id: string; student_id: string; kind: string; starts: string | null; ends: string | null; minutes: number | null }[];
  const names = new Map(students.map((s) => [s.id, `${s.last_name.toUpperCase()} ${s.first_name}${s.matricule ? ` (N° ${s.matricule})` : ""}`]));

  return (
    <>
      <PageHeader title="Faire l'appel" subtitle={tr("Cochez les absents et les retards : les familles sont informées dans leur espace et peuvent justifier en ligne.")} />
      <form className="card mb-5 grid gap-4 sm:grid-cols-4" method="get">
        <div>
          <label htmlFor="classe" className="label">Classe</label>
          <select id="classe" name="classe" defaultValue={classId} className="input">
            {classes.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="jour" className="label">Date</label>
          <input id="jour" name="jour" type="date" defaultValue={day} className="input" />
        </div>
        <div className="flex items-end"><button className="btn-secondary">Afficher</button></div>
      </form>

      {!students.length ? <Empty>Aucun élève inscrit dans cette classe.</Empty> : (
        <Form action={saveRollCall} className="card p-0">
          <input type="hidden" name="class_id" value={classId} />
          <input type="hidden" name="day" value={day} />
          <div className="flex flex-wrap items-end gap-4 border-b border-slate-100 p-4">
            {slots.length > 0 && (
              <p className="w-full text-sm text-slate-600">
                Vos cours ce jour-là :{" "}
                {slots.map((s) => (
                  <Link key={s.id} href={`?classe=${classId}&jour=${day}&creneau=${s.id}`}
                    className={"mr-2 inline-block rounded-full px-3 py-1 text-xs font-medium " + (s.id === chosen?.id ? "bg-navy text-white" : "bg-slate-100 text-navy hover:bg-sky-50")}>
                    {hhmm(s.starts)}–{hhmm(s.ends)} · {s.subjects?.name}
                  </Link>
                ))}
              </p>
            )}
            <p className="w-full text-sm text-slate-600">
              {done?.length
                ? <><Badge tone="green">Appel fait</Badge> {done.map((d) => `${hhmm(d.starts)}–${hhmm(d.ends)}`).join(", ")}</>
                : "Validez même si tout le monde est présent : l'appel constate aussi que votre cours a eu lieu."}
            </p>
            <div><label htmlFor="starts" className="label">Début du cours</label><input id="starts" name="starts" type="time" defaultValue={chosen?.starts.slice(0, 5) ?? "08:00"} className="input" /></div>
            <div><label htmlFor="ends" className="label">Fin du cours</label><input id="ends" name="ends" type="time" defaultValue={chosen?.ends.slice(0, 5) ?? "09:00"} className="input" /></div>
          </div>
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>{tr("Élève")}</th><th>Présence</th><th className="w-32">Minutes de retard</th></tr></thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id}>
                    <td className="font-medium text-navy">{s.last_name.toUpperCase()} {s.first_name}<StudentNo value={s.matricule} /></td>
                    <td>
                      <fieldset className="flex flex-wrap gap-3 text-sm">
                        <legend className="sr-only">Présence de {s.first_name}</legend>
                        {[["present", "Présent"], ["absent", "Absent"], ["retard", "En retard"]].map(([v, l]) => (
                          <label key={v} className="inline-flex cursor-pointer items-center gap-1.5">
                            <input type="radio" name={`presence_${s.id}`} value={v} defaultChecked={v === "present"} className="accent-[var(--color-electric)]" /> {l}
                          </label>
                        ))}
                      </fieldset>
                    </td>
                    <td>
                      <label className="sr-only" htmlFor={`m-${s.id}`}>Minutes de retard</label>
                      <input id={`m-${s.id}`} name={`minutes_${s.id}`} type="number" min={1} max={240} placeholder="5" className="input py-1.5" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end border-t border-slate-100 p-4"><Submit>Valider l&apos;appel</Submit></div>
        </Form>
      )}

      <h2 className="mt-8 mb-3 font-semibold text-navy">Déjà signalés le {fmtDay(day)}</h2>
      {!recorded.length ? <Empty>Aucune absence ni aucun retard pour cette classe ce jour-là.</Empty> : (
        <ul className="card divide-y divide-slate-100">
          {recorded.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span><span className="font-medium text-navy">{names.get(r.student_id) ?? "Élève"}</span> · {ATT_KIND[r.kind]} {r.starts ? `(${hhmm(r.starts)}${r.ends ? `–${hhmm(r.ends)}` : ""})` : ""}{r.minutes ? ` · ${r.minutes} min` : ""}</span>
              <Badge tone={r.kind === "absence" ? "red" : "amber"}>{ATT_KIND[r.kind]}</Badge>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
