import { UserCheck } from "lucide-react";
import { addDelegate, removeDelegate } from "@/app/actions/delegues";
import { ConfirmAction, Field, Form, Submit } from "./form";
import type { createClient } from "@/lib/supabase/server";
import { adapt } from "@/lib/terms";

type DB = Awaited<ReturnType<typeof createClient>>;
type Kid = { id: string; first_name: string; last_name: string; matricule?: string | null };

/** Délégués de la classe : ils notent les devoirs donnés en classe à la place des enseignants. */
export async function DelegatesBox({ supabase, classId, students, schoolType }: { supabase: DB; classId: string; students: Kid[]; schoolType: string | null }) {
  const { data } = await supabase.from("class_delegates").select("student_id, title").eq("class_id", classId);
  const rows = (data ?? []) as { student_id: string; title: string }[];
  const byId = new Map(students.map((s) => [s.id, s]));
  const others = students.filter((s) => !rows.some((r) => r.student_id === s.id));
  return (
    <section className="card mt-6">
      <h2 className="flex items-center gap-2 font-semibold text-navy"><UserCheck size={18} aria-hidden /> Délégués de classe</h2>
      <p className="mt-1 text-sm text-slate-600">{adapt("Les délégués peuvent noter eux-mêmes les devoirs et exercices donnés en classe : toute la classe et les parents/tuteurs les voient aussitôt. Les enseignants peuvent les corriger ou les supprimer.", schoolType)}</p>
      {rows.length > 0 && (
        <ul className="mt-4 divide-y divide-slate-100">
          {rows.map((r) => {
            const k = byId.get(r.student_id);
            return (
              <li key={r.student_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><strong>{k ? `${k.first_name} ${k.last_name.toUpperCase()}` : "Élève"}</strong> <span className="text-sm text-slate-500">· {k?.matricule ? `N° ${k.matricule} · ` : ""}{r.title}</span></span>
                <ConfirmAction action={removeDelegate} label="Retirer" confirmLabel="Confirmer le retrait" hidden={{ class_id: classId, student_id: r.student_id }} />
              </li>
            );
          })}
        </ul>
      )}
      {!students.length && <p className="mt-3 text-sm text-slate-500">{adapt("Ajoutez d'abord des élèves à cette classe.", schoolType)}</p>}
      {others.length > 0 && (
        <Form action={addDelegate} className="mt-4 grid gap-3 sm:grid-cols-[1fr_200px_auto] sm:items-end" resetOnSuccess>
          <input type="hidden" name="class_id" value={classId} />
          <Field name="student_id" label="Élève">
            <select id="f-student_id" name="student_id" className="input" defaultValue="">
              <option value="" disabled>Choisir un élève…</option>
              {others.map((s) => <option key={s.id} value={s.id}>{s.last_name.toUpperCase()} {s.first_name}{s.matricule ? ` · N° ${s.matricule}` : ""}</option>)}
            </select>
          </Field>
          <Field name="title" label="Fonction">
            <select id="f-title" name="title" className="input" defaultValue="Délégué">
              <option>Délégué</option><option>Délégué suppléant</option><option>Responsable de classe</option>
            </select>
          </Field>
          <Submit className="btn-primary">Désigner</Submit>
        </Form>
      )}
    </section>
  );
}
