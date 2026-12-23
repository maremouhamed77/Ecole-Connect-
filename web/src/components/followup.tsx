import { addFollowup, removeFollowup } from "@/app/actions/administration";
import { ConfirmAction, Field, Form, Submit } from "./form";
import { Badge } from "./ui";
import { fmtDate } from "@/lib/format";
import { ACTION_LABEL, explain, REASON_LABEL, type Alert, type Followup } from "@/lib/suivi";

export function Reasons({ a, periodType }: { a: Alert; periodType?: string | null }) {
  return (
    <ul className="space-y-1.5 text-sm">
      {a.reasons.map((r) => (
        <li key={r} className="flex flex-wrap items-baseline gap-x-2 gap-y-1"><Badge tone={r === "retards" ? "amber" : "red"}>{REASON_LABEL[r]}</Badge><span className="text-slate-700">{explain(a, r, periodType)}</span></li>
      ))}
    </ul>
  );
}

export function FollowupList({ list, me }: { list: Followup[]; me: string }) {
  if (!list.length) return null;
  return (
    <ul className="divide-y divide-slate-100 text-sm">
      {list.map((f) => (
        <li key={f.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
          <span className="min-w-0">
            <strong className="font-semibold text-navy">{ACTION_LABEL[f.action]}</strong>
            {f.snooze_until && <span className="text-slate-600"> jusqu&apos;au {fmtDate(f.snooze_until)}</span>}
            <span className="text-xs text-slate-500"> · {fmtDate(f.created_at)}{f.created_name ? ` · ${f.created_name}` : ""}</span>
            {f.note && <span className="block whitespace-pre-line text-slate-700">{f.note}</span>}
          </span>
          {f.created_by === me && <ConfirmAction action={removeFollowup} label="Retirer" hidden={{ id: f.id }} className="btn-secondary btn-sm" />}
        </li>
      ))}
    </ul>
  );
}

export function FollowupForm({ studentId, adult }: { studentId: string; adult: boolean }) {
  return (
    <Form action={addFollowup} className="grid gap-3 sm:grid-cols-2" resetOnSuccess>
      <input type="hidden" name="student_id" value={studentId} />
      <Field name="action" label="Ce qui a été fait">
        <select id="f-action" name="action" className="input" defaultValue="appel">
          <option value="appel">{adult ? "Appel à l'étudiant" : "Appel à la famille"}</option><option value="rencontre">Rencontre</option>
          <option value="message">Message envoyé</option><option value="note">Note interne</option><option value="cloture">Classer pour le moment</option>
        </select>
      </Field>
      <Field name="days" label="Si classé, le revoir dans">
        <select id="f-days" name="days" className="input" defaultValue="30"><option value="15">15 jours</option><option value="30">30 jours</option><option value="60">60 jours</option></select>
      </Field>
      <Field name="note" label="Note" className="sm:col-span-2" hint="Visible par l'administration seulement.">
        <textarea id="f-note" name="note" rows={2} maxLength={1000} className="input" />
      </Field>
      <div><Submit>Enregistrer</Submit></div>
    </Form>
  );
}
