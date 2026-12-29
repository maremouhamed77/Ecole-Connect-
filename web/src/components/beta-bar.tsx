"use client";
import { usePathname } from "next/navigation";
import { sendFeedback } from "@/app/actions/beta";
import { Field, Form, Submit } from "./form";

/** École d'essai : rappel « données fictives » et bouton d'avis, sur toutes les pages de tous les espaces. */
export function BetaBar({ school }: { school: string }) {
  const page = usePathname();
  return (
    <details data-beta className="border-b border-amber-200 bg-amber-50 text-amber-900">
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-1.5 text-center text-xs font-medium [&::-webkit-details-marker]:hidden">
        <span>École d&apos;essai : élèves fictifs. N&apos;entrez aucune vraie donnée d&apos;élève.</span>
        <span className="rounded-full bg-amber-900 px-3 py-1 font-semibold text-white">Donner mon avis</span>
      </summary>
      <div className="app mx-auto max-w-xl px-4 pt-2 pb-4">
        <div className="card">
          <Form action={sendFeedback} className="space-y-3" resetOnSuccess>
            <input type="hidden" name="school" value={school} />
            <input type="hidden" name="page" value={page} />
            <Field name="fb_kind" label="Votre avis sur cette page">
              <select id="f-fb_kind" name="fb_kind" className="input" defaultValue="probleme">
                <option value="probleme">Quelque chose ne marche pas</option><option value="idee">Il manque quelque chose</option><option value="bien">Ça me plaît</option>
              </select>
            </Field>
            <Field name="fb_message" label="Expliquez en quelques mots" required>
              <textarea id="f-fb_message" name="fb_message" rows={3} maxLength={2000} className="input" />
            </Field>
            <Submit>Envoyer mon avis</Submit>
          </Form>
        </div>
      </div>
    </details>
  );
}
