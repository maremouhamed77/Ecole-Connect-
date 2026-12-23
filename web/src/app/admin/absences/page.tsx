import Link from "next/link";
import { deleteAttendance, recordAbsence, setJustified } from "@/app/actions/scolarite";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { Badge, Empty, PageHeader, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { etape } from "@/lib/etapes";
import { todayDakar } from "@/lib/distance";
import { ATT_KIND, fmtDay, hhmm } from "@/lib/scolarite";
import { adapt } from "@/lib/terms";

export const metadata = { title: "Absences et retards" };

type Row = {
  id: string; kind: string; day: string; starts: string | null; ends: string | null; minutes: number | null; justified: boolean;
  reason: string | null; family_reason: string | null; students: { first_name: string; last_name: string; matricule: string } | null; classes: { name: string } | null;
};

export default async function AdminAttendance({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, schoolId, active } = await requireRole("admin");
  const tr = (x: string) => adapt(x, active.school_type);
  const one = /^[0-9a-f-]{36}$/.test(sp.eleve ?? "") ? sp.eleve! : null;
  const filter = one ? "toutes" : ["a_traiter", "non_justifiees", "toutes"].includes(sp.filtre ?? "") ? sp.filtre! : "a_traiter";
  let q = supabase.from("attendance").select("id, kind, day, starts, ends, minutes, justified, reason, family_reason, students(first_name, last_name, matricule), classes(name)")
    .eq("school_id", schoolId).order("day", { ascending: false }).limit(200);
  if (one) q = q.eq("student_id", one);
  if (filter === "a_traiter") q = q.eq("justified", false).not("family_reason", "is", null);
  if (filter === "non_justifiees") q = q.eq("justified", false);
  const [{ data }, { count: todayCount }, { count: pending }, { count: unjust }, { data: students }] = await Promise.all([
    q,
    supabase.from("attendance").select("id", { count: "exact", head: true }).eq("school_id", schoolId).eq("day", todayDakar()),
    supabase.from("attendance").select("id", { count: "exact", head: true }).eq("school_id", schoolId).eq("justified", false).not("family_reason", "is", null),
    supabase.from("attendance").select("id", { count: "exact", head: true }).eq("school_id", schoolId).eq("justified", false).eq("kind", "absence"),
    supabase.from("students").select("id, first_name, last_name, matricule").eq("school_id", schoolId).eq("status", "actif").order("last_name").limit(3000),
  ]);
  const rows = (data ?? []) as unknown as Row[];
  const kid = one ? (await supabase.from("students").select("id, first_name, last_name").eq("id", one).eq("school_id", schoolId).maybeSingle()).data : null;
  const tab = (k: string, l: string) => (
    <Link href={`?filtre=${k}`} className={"rounded-full px-3.5 py-1.5 text-sm font-medium " + (!one && filter === k ? "bg-navy text-white" : "bg-white text-navy ring-1 ring-slate-200 hover:bg-sky-50")}>{l}</Link>
  );

  return (
    <>
      <PageHeader title="Absences et retards" subtitle={tr("Les enseignants font l'appel, les familles justifient en ligne, la vie scolaire valide ici.")} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Signalés aujourd'hui" value={todayCount ?? 0} />
        <Stat label="Motifs à valider" value={pending ?? 0} tone="accent" href="?filtre=a_traiter" />
        <Stat label="Absences non justifiées" value={unjust ?? 0} href="?filtre=non_justifiees" />
      </div>

      <details className="card mb-6">
        <summary className="cursor-pointer font-semibold text-navy">Enregistrer une absence ou un retard</summary>
        <Form action={recordAbsence} className="mt-4 grid gap-4 sm:grid-cols-3 lg:grid-cols-6" resetOnSuccess>
          <Field name="student_id" label={tr("Élève")} required className="lg:col-span-2" missing={etape("eleves", students, { schoolType: active.school_type })}>
            <select id="f-student_id" name="student_id" className="input" defaultValue="">
              <option value="" disabled>{students?.length ? "Choisir…" : tr("Aucun élève ajouté")}</option>
              {(students ?? []).map((s) => <option key={s.id} value={s.id}>{s.last_name.toUpperCase()} {s.first_name} · N° {s.matricule}</option>)}
            </select>
          </Field>
          <Field name="kind" label="Type">
            <select id="f-kind" name="kind" className="input"><option value="absence">Absence</option><option value="retard">Retard</option></select>
          </Field>
          <Field name="day" label="Date" type="date" required defaultValue={todayDakar()} />
          <Field name="starts" label="De" type="time" />
          <Field name="ends" label="À (absence)" type="time" />
          <Field name="minutes" label="Minutes (retard)" type="number" />
          <Field name="reason" label="Motif" className="lg:col-span-3" />
          <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="justified" value="1" /> Déjà justifiée</label>
          <div className="flex items-end"><Submit>Enregistrer</Submit></div>
        </Form>
      </details>

      <div className="mb-4 flex flex-wrap gap-2">{tab("a_traiter", "Motifs à valider")}{tab("non_justifiees", "Non justifiées")}{tab("toutes", "Tout l'historique")}</div>
      {kid && <p className="mb-4 text-sm text-slate-600">Uniquement <Link href={`/admin/eleves/${kid.id}`} className="link">{kid.first_name} {kid.last_name.toUpperCase()}</Link>. <Link href="/admin/absences" className="link">Voir tout le monde</Link></p>}
      {!rows.length ? <Empty>Rien à afficher pour ce filtre.</Empty> : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="text-sm">
                  <p className="font-semibold text-navy">{r.students ? `${r.students.last_name.toUpperCase()} ${r.students.first_name} · N° ${r.students.matricule}` : "Élève"} <span className="font-normal text-slate-500">· {r.classes?.name ?? ""}</span></p>
                  <p className="text-slate-600">{ATT_KIND[r.kind]} · {fmtDay(r.day)} {r.starts ? `· ${hhmm(r.starts)}${r.ends ? `–${hhmm(r.ends)}` : ""}` : ""}{r.minutes ? ` · ${r.minutes} min` : ""}</p>
                  {r.family_reason && <p className="mt-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-amber-900">{tr("Motif de la famille")} : {r.family_reason}</p>}
                  {r.reason && <p className="mt-1 text-slate-600">Motif retenu : {r.reason}</p>}
                </div>
                {r.justified ? <Badge tone="green">Justifiée</Badge> : <Badge tone="red">Non justifiée</Badge>}
              </div>
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <Form action={setJustified} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="justified" value={r.justified ? "0" : "1"} />
                  {!r.justified && <input name="reason" defaultValue={r.family_reason ?? ""} placeholder="Motif retenu" aria-label="Motif retenu" className="input w-64 py-1.5" />}
                  <Submit className={r.justified ? "btn-secondary btn-sm" : "btn-primary btn-sm"}>{r.justified ? "Annuler la justification" : "Valider la justification"}</Submit>
                </Form>
                <ConfirmAction action={deleteAttendance} hidden={{ id: r.id }} label="Supprimer" confirmLabel="Supprimer (erreur de saisie)" />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
