import Link from "next/link";
import { redirect } from "next/navigation";
import { login } from "@/app/actions/auth";
import { Field, Form, Submit } from "@/components/form";
import { IdentifierField } from "@/components/identifier-field";
import { getSession } from "@/lib/auth";

export const metadata = { title: "Connexion" };

/** Accueil du site : une seule page de connexion pour tous, l'identifiant ouvre le bon espace. */
export default async function Accueil({ searchParams }: { searchParams: Promise<{ erreur?: string; deconnecte?: string }> }) {
  if (await getSession()) redirect("/espace");
  const { erreur, deconnecte } = await searchParams;
  return (
    <>
      <h1 className="mb-6 text-3xl font-bold tracking-tight text-white">Se connecter</h1>
      {deconnecte && <p role="status" className="mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">Vous êtes déconnecté. À bientôt !</p>}
      {erreur === "lien" && <p role="alert" className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">Ce lien a expiré ou n&apos;est plus valide. Refaites une demande.</p>}
      <Form action={login} className="space-y-4">
        <IdentifierField />
        <Field name="password" label="Mot de passe" type="password" autoComplete="current-password" />
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <label className="flex items-center gap-2 text-slate-700">
            <input type="checkbox" name="remember" defaultChecked className="h-4 w-4 rounded border-slate-300 accent-electric" />
            Rester connecté
          </label>
          <Link href="/mot-de-passe-oublie" className="link">Mot de passe oublié ?</Link>
        </div>
        <Submit className="btn-primary w-full py-3 text-base">Se connecter</Submit>
      </Form>
      <div className="mt-6 border-t border-slate-200 pt-6 text-center">
        <p className="mb-3 text-sm text-slate-600">Pas encore de compte ?</p>
        <Link href="/compte" className="btn-secondary w-full py-3 text-base">Créer un compte</Link>
      </div>
    </>
  );
}
