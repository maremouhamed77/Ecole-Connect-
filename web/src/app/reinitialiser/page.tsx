import Link from "next/link";
import { updatePassword } from "@/app/actions/auth";
import { Field, Form, Submit } from "@/components/form";
import { Logo } from "@/components/ui";

export const metadata = { title: "Nouveau mot de passe" };

export default function Reinit() {
  return (
    <div className="app flex min-h-dvh items-center justify-center p-6">
      <div className="card w-full max-w-sm">
        <Logo />
        <h1 className="mt-6 text-xl font-bold text-navy">Choisir un nouveau mot de passe</h1>
        <Form action={updatePassword} className="mt-4 space-y-4">
          <Field name="password" label="Nouveau mot de passe" type="password" autoComplete="new-password" hint="8 caractères minimum, lettres et chiffres." />
          <Field name="confirm" label="Confirmer le mot de passe" type="password" autoComplete="new-password" />
          <Submit className="btn-primary w-full">Enregistrer</Submit>
        </Form>
        <Link href="/espace" className="link mt-4 inline-block text-sm">Aller à mon espace →</Link>
      </div>
    </div>
  );
}
