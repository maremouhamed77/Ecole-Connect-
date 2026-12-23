import Link from "next/link";
import { redirect } from "next/navigation";
import { activateAccount } from "@/app/actions/auth";
import { Field, Form, Submit } from "@/components/form";
import { getSession } from "@/lib/auth";

export const metadata = { title: "Première connexion" };

export default async function Activation() {
  if (await getSession()) redirect("/espace");
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight text-navy">Première connexion</h1>
      <p className="mt-2 mb-6 text-sm text-slate-500">Utilisez les accès remis par votre établissement, puis choisissez votre propre mot de passe.</p>
      <Form action={activateAccount} className="space-y-4">
        <Field name="identifier" label="Adresse e-mail ou numéro d'identifiant" autoComplete="username" />
        <Field name="temp" label="Mot de passe provisoire" type="password" autoComplete="one-time-code" />
        <Field name="password" label="Nouveau mot de passe" type="password" autoComplete="new-password" hint="8 caractères minimum, avec au moins une lettre et un chiffre." />
        <Field name="confirm" label="Confirmer le nouveau mot de passe" type="password" autoComplete="new-password" />
        <Submit className="btn-primary w-full py-3 text-base">Enregistrer et me connecter</Submit>
      </Form>
      <Link href="/" className="link mt-6 inline-block text-sm">← Retour à la connexion</Link>
    </>
  );
}
