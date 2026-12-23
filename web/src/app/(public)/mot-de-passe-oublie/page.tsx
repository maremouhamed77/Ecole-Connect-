import Link from "next/link";
import { forgotPassword } from "@/app/actions/auth";
import { Field, Form, Submit } from "@/components/form";

export const metadata = { title: "Mot de passe oublié" };

export default function Oubli() {
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight text-white">Mot de passe oublié</h1>
      <p className="mt-1 mb-6 text-sm text-slate-500">
        Saisissez l&apos;adresse e-mail personnelle que votre établissement a enregistrée pour vous. Vous recevrez un lien pour choisir un nouveau mot de passe.
      </p>
      <Form action={forgotPassword} className="space-y-4">
        <Field name="email" label="Adresse e-mail personnelle" type="email" autoComplete="email" />
        <Submit className="btn-primary w-full">Envoyer le lien</Submit>
      </Form>
      <p className="mt-6 text-sm text-slate-500">
        Pas d&apos;adresse e-mail ? Le secrétariat peut réinitialiser votre mot de passe.
      </p>
      <Link href="/" className="link mt-4 inline-block text-sm">← Retour à la connexion</Link>
    </>
  );
}
