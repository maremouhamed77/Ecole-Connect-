import { cancelAccessRequest, recordAccessRequest } from "@/app/admin/actions";
import { todayDakar } from "@/lib/distance";
import { fmtDate } from "@/lib/format";
import { CHANNELS } from "@/lib/parente";
import { ConfirmAction, Field, Form, Submit } from "./form";
import { Badge } from "./ui";

/** Élève mineur : la demande d'un parent/tuteur, enregistrée avant de remettre l'identifiant et le mot de passe. */
export function AccessRequestForm({ studentId, noBirthDate, active, tutors }: {
  studentId: string; noBirthDate: boolean; active: boolean; tutors: { id: string; name: string }[];
}) {
  return (
    <section className="card" aria-label="Demande du parent/tuteur">
      <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold text-navy">Compte de connexion</h2><Badge tone="amber">Élève mineur</Badge></div>
      <p className="mt-2 text-sm text-slate-600">
        L&apos;identifiant et le mot de passe de l&apos;élève ne sont remis qu&apos;à la demande d&apos;un parent/tuteur.
        {active && " Son compte actuel continue de fonctionner."}
        {noBirthDate && " Sans date de naissance, l'élève est considéré comme mineur."}
      </p>
      {!tutors.length ? <p className="mt-3 text-sm text-slate-600">Rattachez d&apos;abord un parent/tuteur dans l&apos;encadré <a href="#tuteurs" className="link">Parents/Tuteurs</a>.</p> : (
        <Form action={recordAccessRequest} className="mt-3 space-y-3">
          <input type="hidden" name="student_id" value={studentId} />
          <Field name="requested_by" label="Demande faite par" required>
            <select id="f-requested_by" name="requested_by" className="input" defaultValue={tutors.length === 1 ? tutors[0].id : ""}>
              {tutors.length > 1 && <option value="">— Choisir —</option>}
              {tutors.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </Field>
          <Field name="channel" label="Comment">
            <select id="f-channel" name="channel" className="input">{CHANNELS.map((x) => <option key={x}>{x}</option>)}</select>
          </Field>
          <Field name="requested_on" label="Date de la demande" type="date" defaultValue={todayDakar()} />
          <Submit className="btn-accent btn-sm">Enregistrer la demande</Submit>
        </Form>
      )}
    </section>
  );
}

export type AccessRequest = { id: string; requester: string; channel: string; requested_on: string };
export function AccessRequestNote({ request, studentId, canCancel }: { request: AccessRequest; studentId: string; canCancel: boolean }) {
  return (
    <section className="card space-y-2" aria-label="Demande du parent/tuteur">
      <h2 className="font-semibold text-navy">Demande du parent/tuteur</h2>
      <p className="text-sm text-slate-600">Identifiant demandé par <strong className="text-navy">{request.requester}</strong>, {request.channel}, le {fmtDate(request.requested_on)}.</p>
      {canCancel && <ConfirmAction action={cancelAccessRequest} label="Annuler la demande" confirmLabel="Confirmer l'annulation" hidden={{ id: request.id, student_id: studentId }} />}
    </section>
  );
}
