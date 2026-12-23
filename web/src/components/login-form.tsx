import Link from "next/link";
import { redirect } from "next/navigation";
import { login } from "@/app/actions/auth";
import { Field, Form, Submit } from "@/components/form";
import { getSession } from "@/lib/auth";

export type LoginParams = Promise<{ erreur?: string; deconnecte?: string }>;

/** Page d'accueil du site : identifiant et mot de passe, rien d'autre. */
export async function LoginForm({ searchParams }: { searchParams: LoginParams }) {
  if (await getSession()) redirect("/espace");
  const { erreur, deconnecte } = await searchParams;
  return (
    <>
      <h1 className="mb-6 text-3xl font-bold tracking-tight text-navy">Se connecter</h1>
      {deconnecte && (
        <p role="status" className="mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">Vous êtes déconnecté. À bientôt !</p>
      )}
      {erreur === "lien" && (
        <p className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">Ce lien a expiré ou n&apos;est plus valide. Refaites une demande.</p>
      )}
      <Form action={login} className="space-y-4">
        <Field name="identifier" label="Adresse e-mail ou numéro d'identifiant" autoComplete="username" />
        <Field name="password" label="Mot de passe" type="password" autoComplete="current-password" />
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <label className="flex items-center gap-2 text-slate-700">
            <input type="checkbox" name="remember" defaultChecked className="h-4 w-4 rounded border-slate-300 accent-navy" />
            Rester connecté
          </label>
          <Link href="/mot-de-passe-oublie" className="link">Mot de passe oublié ?</Link>
        </div>
        <Submit className="btn-primary w-full py-3 text-base">Se connecter</Submit>
      </Form>
      <p className="mt-5 text-sm text-slate-600">Première connexion ? <Link href="/activation" className="link">Choisir mon mot de passe</Link></p>
      <p className="mt-6 rounded-lg bg-slate-100 p-4 text-sm text-slate-600">
        Accès réservé. Si vous n&apos;avez pas vos identifiants, adressez-vous au secrétariat de votre établissement.
      </p>
    </>
  );
}
