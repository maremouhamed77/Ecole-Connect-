import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { markDocuments, remindFamilies } from "@/app/actions/dossiers";
import { CHANNEL_LABEL, waPhone, type Channel, type Contact, type DocLine, type DocStatus } from "@/lib/dossiers";
import { fmtDate } from "@/lib/format";
import type { ActionState } from "@/lib/auth";
import { Form, Submit } from "./form";
import { Badge } from "./ui";

/** Un clic pour pointer une pièce. */
export function MarkButton({ student, doc, to, children, label }: { student: string; doc: string; to: DocStatus; children: React.ReactNode; label?: string }) {
  return (
    <Form action={markDocuments} className="inline-flex flex-wrap">
      <input type="hidden" name="change" value={`${student}:${doc}:${to}`} />
      <Submit className="btn-secondary btn-sm">{label && <span className="sr-only">{label} : </span>}{children}</Submit>
    </Form>
  );
}

/** Relance d'une famille : par la messagerie si elle a un compte, sinon par WhatsApp. */
export function RemindButtons({ student, contacts, adult, action = remindFamilies, whatsapp = "/admin/dossiers/whatsapp" }: {
  student: string; contacts: Contact[]; adult: boolean; action?: (s: ActionState, f: FormData) => Promise<ActionState>; whatsapp?: string;
}) {
  const phones = contacts.filter((c) => waPhone(c.phone));
  const account = contacts.some((c) => c.account);
  return (
    <div className="flex flex-wrap items-start gap-2">
      {account && <Form action={action}><input type="hidden" name="students" value={student} /><Submit className="btn-primary btn-sm">Relancer par message</Submit></Form>}
      {phones.map((c) => (
        <form key={c.parent_id ?? "eleve"} method="post" action={whatsapp} target="_blank">
          <input type="hidden" name="eleve" value={student} />{c.parent_id && <input type="hidden" name="parent" value={c.parent_id} />}
          <button className="btn-secondary btn-sm">WhatsApp{adult ? "" : ` · ${c.name}`}</button>
        </form>
      ))}
      {!account && !phones.length && <p className="text-xs text-slate-500">{adult ? "Ni compte ni téléphone utilisable." : contacts.length ? "Aucun parent/tuteur n'a de compte ni de téléphone utilisable." : "Aucun parent/tuteur rattaché."} <Link href={`/admin/eleves/${student}`} className="link">Compléter la fiche</Link></p>}
    </div>
  );
}

const LABEL: Record<DocStatus, string> = { recu: "Reçu", dispense: "Dispensé", manquant: "Manquant" };
const TONE = { recu: "green", dispense: "slate", manquant: "amber" } as const;

/** Section « Dossier d'inscription » de la fiche élève. */
export async function StudentDossier({ supabase, schoolId, studentId, contacts, adult }: { supabase: SupabaseClient; schoolId: string; studentId: string; contacts: Contact[]; adult: boolean }) {
  const [{ data }, { data: rem }] = await Promise.all([
    supabase.rpc("document_status", { p_school: schoolId, p_student: studentId }),
    supabase.from("document_reminders").select("id, channel, items, sent_at, sent_name").eq("student_id", studentId).order("sent_at", { ascending: false }).limit(5),
  ]);
  const docs = (data ?? []) as DocLine[], reminders = (rem ?? []) as { id: string; channel: Channel; items: string[]; sent_at: string; sent_name: string | null }[];
  return (
    <section className="card space-y-3" id="pieces">
      <h2 className="font-semibold text-navy">Pièces du dossier</h2>
      {!docs.length ? <p className="text-sm text-slate-600">Aucune pièce demandée. <Link href="/admin/dossiers/pieces" className="link">Choisir les pièces</Link></p> : (
        <ul className="divide-y divide-slate-100 text-sm">
          {docs.map((d) => (
            <li key={d.document_id} className="space-y-1.5 py-2.5">
              <div className="flex items-start justify-between gap-2"><span className="font-medium text-navy">{d.label}</span><Badge tone={TONE[d.status]}>{LABEL[d.status]}</Badge></div>
              {d.recorded_at && d.status !== "manquant" && <p className="text-xs text-slate-500">{fmtDate(d.recorded_at)}{d.recorded_name ? ` · ${d.recorded_name}` : ""}</p>}
              <div className="flex flex-wrap gap-2">
                {d.status === "manquant"
                  ? <><MarkButton student={studentId} doc={d.document_id} to="recu" label={d.label}>Reçu</MarkButton><MarkButton student={studentId} doc={d.document_id} to="dispense" label={d.label}>Dispenser</MarkButton></>
                  : <MarkButton student={studentId} doc={d.document_id} to="manquant" label={d.label}>Remettre en manquant</MarkButton>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {docs.some((d) => d.status === "manquant") && <RemindButtons student={studentId} contacts={contacts} adult={adult} />}
      {reminders.length > 0 && <ul className="space-y-1 text-xs text-slate-500">{reminders.map((r) => <li key={r.id}>Relance {CHANNEL_LABEL[r.channel]} le {fmtDate(r.sent_at)}{r.sent_name ? ` · ${r.sent_name}` : ""} : {r.items.join(", ")}</li>)}</ul>}
    </section>
  );
}
