import Link from "next/link";
import { notFound } from "next/navigation";
import { confirmMonth, reopenStatement, setRecord, validateStatement } from "@/app/actions/administration";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { MonthNav } from "@/components/month-nav";
import { Badge, Empty, PageHeader, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { etape } from "@/lib/etapes";
import { todayDakar } from "@/lib/distance";
import { fmtDate, fmtXof } from "@/lib/format";
import { hours, LINE_STATUS, monthLabel, monthOf, proof } from "@/lib/heures";
import { currentClasses } from "@/lib/school";
import { fmtDay, hhmm } from "@/lib/scolarite";
import { loadStatement } from "../data";

export const metadata = { title: "Heures d'un vacataire" };

export default async function TeacherHours({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params, sp = await searchParams;
  const { supabase, schoolId } = await requireRole("admin");
  const { data: t } = await supabase.from("teachers").select("id, first_name, last_name, specialty").eq("id", id).eq("school_id", schoolId).maybeSingle();
  if (!t) notFound();
  const today = todayDakar(), month = monthOf(sp.mois, today);
  const [st, classes] = await Promise.all([loadStatement(supabase, id, month), currentClasses(supabase, schoolId)]);
  const tot = st.totals, locked = !!st.validated_at, hidden = { teacher_id: id, month };

  return (
    <>
      <Link href={`/admin/heures?mois=${month}`} className="link text-sm">← Heures des vacataires</Link>
      <PageHeader title={`${t.first_name} ${t.last_name.toUpperCase()}`} subtitle={[t.specialty, `heures de ${monthLabel(month)}`].filter(Boolean).join(" · ")}
        actions={<a href={`/admin/heures/pdf?mois=${month}&enseignant=${id}`} target="_blank" className="btn-secondary">{locked ? "État du mois (PDF)" : "État provisoire (PDF)"}</a>} />
      <MonthNav month={month} max={today.slice(0, 7)} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Prévu" value={hours(tot.planned)} /><Stat label="Fait" value={hours(tot.done)} hint={Number(tot.missed) ? `${hours(tot.missed)} non faites` : undefined} />
        <Stat label="Taux horaire" value={tot.rate ? fmtXof(tot.rate) : "—"} href={`/admin/enseignants/${id}`} hint="Modifier dans sa fiche" /><Stat label="Montant brut" value={tot.amount !== null ? fmtXof(Number(tot.amount)) : "—"} hint="Avant retenues" />
      </div>
      {tot.overlap && <p className="mb-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">Certains cours ont lieu au même moment dans plusieurs classes : ces heures sont comptées une seule fois.</p>}

      <section className="card mb-6 flex flex-wrap items-center justify-between gap-3">
        {locked ? (
          <><p className="text-sm"><Badge tone="green">Validé</Badge> le {fmtDate(st.validated_at)}{st.validated_name ? ` par ${st.validated_name}` : ""}. Les chiffres ne bougent plus.</p>
            <ConfirmAction key="reopenStatement" action={reopenStatement} label="Rouvrir pour corriger" confirmLabel="Oui, rouvrir" className="btn-secondary btn-sm" hidden={hidden} /></>
        ) : tot.to_check ? (
          <><p className="text-sm"><strong className="text-navy">{tot.to_check} cours à vérifier.</strong> Répondez ligne par ligne, ou en une fois si tous ont eu lieu.</p>
            <ConfirmAction key="confirmMonth" action={confirmMonth} label="Tous ont eu lieu" confirmLabel="Oui, les compter tous" className="btn-secondary btn-sm" hidden={hidden} /></>
        ) : tot.to_come ? <p className="text-sm text-slate-600">Encore {tot.to_come} cours à venir. Vous pourrez valider l&apos;état une fois le dernier cours passé.</p>
          : st.lines.length ? (
            <><p className="text-sm"><strong className="text-navy">Tout est vérifié.</strong> Validez pour figer l&apos;état remis à la paie.</p>
              <ConfirmAction key="validateStatement" action={validateStatement} label="Valider l'état du mois" confirmLabel="Oui, valider" className="btn-primary btn-sm" hidden={hidden} /></>
          ) : <p className="text-sm text-slate-600">Aucun cours ce mois-ci.</p>}
      </section>

      {!st.lines.length ? <Empty>Aucun cours prévu : ajoutez ses créneaux dans les <Link href="/admin/emplois-du-temps" className="link">emplois du temps</Link>.</Empty> : (
        <ul className="card divide-y divide-slate-100 p-0">
          {st.lines.map((l) => {
            const s = LINE_STATUS[l.status], h = { teacher_id: id, class_id: l.class_id, day: l.day, starts: l.starts.slice(0, 5), ends: l.ends.slice(0, 5) };
            return (
              <li key={`${l.day}${l.starts}${l.class_id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="min-w-0">
                  <strong className="font-semibold text-navy capitalize">{fmtDay(l.day)}</strong> · {hhmm(l.starts)}–{hhmm(l.ends)} · {l.class_name}{l.subject ? ` · ${l.subject}` : ""}
                  <span className="block text-xs text-slate-500">{[l.planned ? "" : "Hors emploi du temps", proof(l), l.note].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <Badge tone={s.tone}>{s.label}</Badge>
                  {!locked && l.status !== "a_venir" && l.status !== "fait" && <ConfirmAction action={setRecord} label="A eu lieu" className="btn-secondary btn-sm" hidden={{ ...h, status: "fait" }} />}
                  {!locked && (l.status === "a_verifier" || l.status === "fait") && <ConfirmAction action={setRecord} label="N'a pas eu lieu" hidden={{ ...h, status: "non_fait" }} />}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {!locked && (
        <details className="card mt-6">
          <summary className="cursor-pointer font-semibold text-navy">Ajouter une heure hors emploi du temps</summary>
          <Form action={setRecord} className="mt-4 grid gap-4 sm:grid-cols-4" resetOnSuccess>
            <input type="hidden" name="teacher_id" value={id} /><input type="hidden" name="status" value="fait" />
            <Field name="class_id" label="Classe" required missing={etape("classes", classes)}>
              <select id="f-class_id" name="class_id" className="input" defaultValue=""><option value="" disabled>{classes.length ? "Choisir…" : "Aucune classe créée"}</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            </Field>
            <Field name="day" label="Date" type="date" required /><Field name="starts" label="Début" type="time" required /><Field name="ends" label="Fin" type="time" required />
            <Field name="note" label="Motif" required placeholder="ex. Rattrapage du 12, remplacement" className="sm:col-span-4" />
            <div><Submit>Ajouter</Submit></div>
          </Form>
        </details>
      )}
    </>
  );
}
