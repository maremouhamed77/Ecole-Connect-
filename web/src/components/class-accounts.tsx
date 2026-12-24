"use client";
import Link from "next/link";
import { useActionState } from "react";
import { generateClassAccounts, type CredState } from "@/app/admin/onboarding-actions";
import { Field, Submit } from "./form";
import { etape } from "@/lib/etapes";

export function ClassAccounts({ classes, parents }: { classes: { id: string; name: string }[]; parents: boolean }) {
  const [state, action] = useActionState<CredState, FormData>(generateClassAccounts, {});
  return (
    <div>
      <form action={action} className="flex flex-wrap items-end gap-3 print:hidden">
        <Field name="class_id" label="Classe" missing={etape("classes", classes)}>
          <select id="f-class_id" name="class_id" className="input" defaultValue="">
            <option value="">{classes.length ? "— Choisir —" : "Aucune classe créée"}</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        {parents && <label className="flex items-center gap-2 pb-3 text-sm"><input type="checkbox" name="parents" defaultChecked className="accent-navy" /> Inclure les parents/tuteurs rattachés</label>}
        <Submit>Générer les accès</Submit>
      </form>
      {state.error && <p className="mt-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-800">{state.error}</p>}
      {state.message && <p className="mt-3 rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-800 print:hidden">{state.message}</p>}
      {!!state.withheld?.length && (
        <div className="mt-3 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 print:hidden">
          <p><strong>{state.withheld.length} élève(s) mineur(s) sans demande d&apos;un parent/tuteur.</strong> Leur identifiant n&apos;est pas remis. Pour enregistrer une demande, ouvrez la fiche de l&apos;élève :</p>
          <p className="mt-1 flex max-h-48 flex-wrap gap-x-4 gap-y-1 overflow-y-auto">{state.withheld.map((s) => <Link key={s.id} href={`/admin/eleves/${s.id}`} target="_blank" className="link">{s.name}</Link>)}</p>
        </div>
      )}
      {!!state.creds?.length && (
        <div className="mt-4">
          <div className="flex items-center justify-between print:hidden">
            <p className="text-sm text-amber-800">Les mots de passe provisoires ne seront plus affichés : imprimez ou recopiez cette liste maintenant.</p>
            <button onClick={() => window.print()} className="btn-secondary btn-sm">Imprimer la fiche</button>
          </div>
          <h3 className="mt-4 hidden text-lg font-bold print:block">Accès ÉcoleConnect · {state.className}</h3>
          <table className="table mt-3">
            <thead><tr><th>Nom</th><th>Profil</th><th>Identifiant</th><th>Mot de passe provisoire</th></tr></thead>
            <tbody>
              {state.creds.map((c, i) => (
                <tr key={i}><td>{c.name}</td><td>{c.role}</td><td className="font-mono">{c.login}</td>
                  <td className="font-mono font-semibold">{c.password ?? <span className="font-sans text-xs text-slate-500">{c.note}</span>}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-slate-500">Première connexion : ouvrir le site, toucher « Créer un compte », puis saisir l&apos;identifiant et le mot de passe provisoire ci-dessus. L&apos;identifiant contient le numéro de {parents ? "l'élève. Ses parents/tuteurs ont le même numéro, précédé de PAR, et leur propre mot de passe" : "l'étudiant"}. Le mot de passe peut être changé depuis « Mon profil ».</p>
        </div>
      )}
    </div>
  );
}
