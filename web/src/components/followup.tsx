import Link from "next/link";
import { addFollowup, removeFollowup } from "@/app/actions/administration";
import { ConfirmAction, Field, Form, Submit } from "./form";
import { Badge } from "./ui";
import { fmtDate } from "@/lib/format";
import { MAX_ADVICE, WITH_MESSAGE, type Advice } from "@/lib/conseils";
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

/** Actions conseillées, numérotées par ordre d'utilité. example : élève fictif, sans bouton. */
export function AdviceList({ studentId, advice, adult, example = false }: { studentId: string; advice: Advice[]; adult: boolean; example?: boolean }) {
  return (
    <div className="rounded-xl bg-sky-50 p-4 ring-1 ring-sky-100">
      <h3 className="text-sm font-semibold text-navy">Actions conseillées</h3>
      {!advice.length ? <p className="mt-1 text-sm text-slate-700">Tout ce qui était conseillé a été fait. Vous pouvez classer ce signalement pour le moment, avec « Noter une action ».</p> : (
        <ol className="mt-2 divide-y divide-slate-200/70">
          {advice.slice(0, MAX_ADVICE).map((x, i) => (
            <li key={x.key} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-2.5 last:pb-0">
              <span className="min-w-0 flex-1 basis-64 text-sm"><strong className="font-semibold text-navy">{i + 1}. {x.title}</strong><span className="block text-slate-600">{x.why}</span></span>
              {!example && (
                <span className="flex flex-wrap items-center gap-2">
                  {WITH_MESSAGE.includes(x.key) && <Link href={`/admin/messages/nouveau?eleve=${studentId}&modele=${x.key}`} className="btn-secondary btn-sm">{adult ? "Préparer le message" : "Préparer le message à la famille"}</Link>}
                  <Form action={addFollowup}>
                    <input type="hidden" name="student_id" value={studentId} /><input type="hidden" name="advice" value={x.key} />
                    <input type="hidden" name="action" value={x.record} /><input type="hidden" name="note" value={x.title} />
                    <Submit className="btn-secondary btn-sm">C&apos;est fait</Submit>
                  </Form>
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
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
