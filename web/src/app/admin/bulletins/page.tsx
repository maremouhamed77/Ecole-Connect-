import Link from "next/link";
import { publishBulletins, reopenBulletins, saveCouncil } from "@/app/actions/bulletins";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { BULLETIN_SELECT, MENTIONS, nbPeriods, note2, ordinal, type BulletinData, type BulletinRow } from "@/lib/bulletin";
import { fmtDate } from "@/lib/format";
import { avgTone, PERIOD_LABEL } from "@/lib/scolarite";
import { currentClasses } from "@/lib/school";
import { StudentNo } from "@/components/student-no";
import { adapt } from "@/lib/terms";

export const metadata = { title: "Bulletins" };

export default async function AdminBulletins({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, schoolId, active } = await requireRole("admin");
  const tr = (x: string) => adapt(x, active.school_type);
  const [classes, { data: school }] = await Promise.all([
    currentClasses(supabase, schoolId), supabase.from("schools").select("period_type").eq("id", schoolId).single(),
  ]);
  if (!classes.length) return (<><PageHeader title="Bulletins" /><Empty>Créez d&apos;abord vos classes de l&apos;année en cours. <Link href="/admin/classes" className="link">Créer mes classes</Link></Empty></>);
  const type = school?.period_type ?? "semestre", last = nbPeriods(type);
  const classId = classes.some((c) => c.id === sp.classe) ? sp.classe! : classes[0].id;
  const period = Number(sp.periode) >= 1 && Number(sp.periode) <= last ? Number(sp.periode) : 1;
  const [{ data: live }, { data: saved }, { data: state }, { data: enr }] = await Promise.all([
    supabase.rpc("preview_bulletins", { p_class: classId, p_period: period }),
    supabase.from("bulletins").select(BULLETIN_SELECT).eq("class_id", classId).eq("period", period),
    supabase.from("bulletin_periods").select("starts_on, ends_on, published_at").eq("class_id", classId).eq("period", period).maybeSingle(),
    supabase.from("enrollments").select("students(id, first_name, last_name, matricule)").eq("class_id", classId).eq("status", "actif"),
  ]);
  const rowOf = new Map(((saved ?? []) as BulletinRow[]).map((b) => [b.student_id, b]));
  const published = !!state?.published_at;
  const dataOf = new Map(((live ?? []) as { student_id: string; data: BulletinData }[]).map((x) => [x.student_id, published ? rowOf.get(x.student_id)?.data ?? null : x.data]));
  const students = ((enr ?? []).map((e) => e.students) as unknown as { id: string; first_name: string; last_name: string; matricule: string }[])
    .sort((a, b) => a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name));
  const lines = students.flatMap((s) => dataOf.get(s.id)?.subjects ?? []);
  const missing = lines.filter((l) => !l.comment).length;
  const hidden = { class_id: classId, period: String(period) };
  const hasGrades = lines.length > 0;

  return (
    <>
      <PageHeader title="Bulletins" subtitle={tr("Moyennes et rangs calculés à partir des notes. Ajoutez l'avis du conseil, puis publiez aux familles.")}
        actions={hasGrades ? <a href={`/bulletins/pdf?classe=${classId}&periode=${period}`} target="_blank" className="btn-secondary">{published ? "PDF de la classe" : "PDF provisoire"}</a> : undefined} />
      <form method="get" className="mb-5 flex flex-wrap items-end gap-3">
        <div><label htmlFor="classe" className="label">Classe</label>
          <select id="classe" name="classe" defaultValue={classId} className="input min-w-48">{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div><label htmlFor="periode" className="label">Période</label>
          <select id="periode" name="periode" defaultValue={period} className="input">{Array.from({ length: last }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{PERIOD_LABEL(type, n)}</option>)}</select></div>
        <button className="btn-secondary">Afficher</button>
      </form>

      {!hasGrades ? <Empty>Aucune note pour cette classe sur cette période.</Empty> : (
        <>
          <section className="card mb-5 flex flex-wrap items-center justify-between gap-4">
            <div className="text-sm">
              {published ? <Badge tone="green">Publiés le {fmtDate(state!.published_at)}</Badge> : <Badge tone="amber">Non publiés</Badge>}
              <p className="mt-2 text-slate-600">
                {published ? tr("Les familles les voient et peuvent les télécharger. Pour corriger, rouvrez la période : ils seront masqués jusqu'à la prochaine publication.")
                  : missing ? `${missing} appréciation(s) d'enseignant manquante(s) sur ${lines.length}. Enregistrez vos saisies avant de publier.` : "Toutes les appréciations sont saisies. Enregistrez vos saisies avant de publier."}
              </p>
            </div>
            {published
              ? <ConfirmAction key="r" action={reopenBulletins} label="Rouvrir pour corriger" confirmLabel={tr("Masquer aux familles et rouvrir")} hidden={hidden} />
              : <ConfirmAction key="p" action={publishBulletins} label={tr("Publier aux familles")} confirmLabel="Confirmer la publication" className="btn-primary" hidden={hidden} />}
          </section>

          <Form key={`${classId}-${period}-${published}`} action={saveCouncil}>
            <input type="hidden" name="class_id" value={classId} /><input type="hidden" name="period" value={period} />
            {!published && (
              <div className="mb-4 flex flex-wrap items-end gap-3">
                <Field name="starts_on" label="Début de la période" type="date" defaultValue={state?.starts_on} />
                <Field name="ends_on" label="Fin de la période" type="date" defaultValue={state?.ends_on} />
                <p className="max-w-md pb-2 text-xs text-slate-500">Ces dates servent à compter les absences et les retards. Sans dates : depuis la rentrée jusqu&apos;à aujourd&apos;hui.</p>
              </div>
            )}
            <ul className="space-y-3">
              {students.map((s) => {
                const d = dataOf.get(s.id), b = rowOf.get(s.id);
                return (
                  <li key={s.id} className="card">
                    <input type="hidden" name="eleve" value={s.id} />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-navy">{s.last_name.toUpperCase()} {s.first_name}<StudentNo value={s.matricule} /></p>
                      <p className="text-sm text-slate-500">
                        <strong className={"text-base tabular-nums " + avgTone(d?.general ?? null)}>{note2(d?.general)}</strong>/20
                        {d?.rank ? ` · ${ordinal(d.rank)} sur ${d.ranked}` : ""}{d ? ` · ${d.absences} absence(s), ${d.lates} retard(s)` : ""}
                        {published && b?.published_at && <> · <a className="link" target="_blank" href={`/bulletins/pdf?id=${b.id}`}>PDF</a></>}
                      </p>
                    </div>
                    {published ? (
                      <p className="mt-2 text-sm text-slate-600">{b?.mention && <strong>{b.mention}. </strong>}{b?.council_comment ?? "Sans appréciation du conseil."}{b?.decision && ` Décision : ${b.decision}`}</p>
                    ) : (
                      <div className="mt-3 grid gap-3 md:grid-cols-[1fr_200px]">
                        <textarea name={`comment_${s.id}`} aria-label={`Appréciation du conseil pour ${s.first_name} ${s.last_name}`} rows={2} maxLength={500} className="input" placeholder="Appréciation du conseil de classe" defaultValue={b?.council_comment ?? ""} />
                        <select name={`mention_${s.id}`} aria-label={`Mention pour ${s.first_name} ${s.last_name}`} className="input self-start" defaultValue={b?.mention ?? ""}>
                          <option value="">Sans mention</option>{MENTIONS.map((m) => <option key={m}>{m}</option>)}
                        </select>
                        {period === last && <input name={`decision_${s.id}`} aria-label={`Décision pour ${s.first_name} ${s.last_name}`} maxLength={150} className="input md:col-span-2" placeholder="Décision de fin d'année, ex. Admis en classe supérieure" defaultValue={b?.decision ?? ""} />}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {!published && <div className="mt-5"><Submit>Enregistrer le conseil de classe</Submit></div>}
          </Form>
        </>
      )}
    </>
  );
}
