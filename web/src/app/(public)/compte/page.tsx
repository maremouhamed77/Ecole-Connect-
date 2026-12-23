import Link from "next/link";
import { redirect } from "next/navigation";
import { activateAccount } from "@/app/actions/auth";
import { Field, Form, Submit } from "@/components/form";
import { IdentifierField } from "@/components/identifier-field";
import { getSession } from "@/lib/auth";

export const metadata = { title: "Créer un compte" };

/** Création d'un compte : toujours avec les accès remis par l'établissement, pour qu'un inconnu ne puisse pas entrer. */
export default async function Compte() {
  if (await getSession()) redirect("/espace");
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight text-white">Créer un compte</h1>
      <p className="mt-2 mb-6 text-sm text-slate-600">
        Votre établissement vous a remis un identifiant et un mot de passe provisoire. Saisissez-les, puis choisissez votre propre mot de passe.
      </p>
      <Form action={activateAccount} className="space-y-4">
        <IdentifierField />
        <Field name="temp" label="Mot de passe provisoire" type="password" autoComplete="one-time-code" />
        <Field name="password" label="Nouveau mot de passe" type="password" autoComplete="new-password" hint="8 caractères minimum, avec au moins une lettre et un chiffre." />
        <Field name="confirm" label="Confirmer le nouveau mot de passe" type="password" autoComplete="new-password" />
        <Submit className="btn-primary w-full py-3 text-base">Créer mon compte</Submit>
      </Form>
      <p className="mt-5 text-sm text-slate-600">Vous n&apos;avez rien reçu ? Adressez-vous au secrétariat de votre établissement.</p>
      <div className="mt-6 border-t border-slate-200 pt-6 text-center">
        <p className="mb-3 text-sm text-slate-600">Vous dirigez un établissement qui n&apos;est pas encore inscrit ?</p>
        <Link href="/nouvel-etablissement" className="btn-secondary w-full py-3">Inscrire mon établissement</Link>
      </div>
      <Link href="/" className="link mt-6 inline-block text-sm">← J&apos;ai déjà un compte</Link>
    </>
  );
}
