import Link from "next/link";
import { redirect } from "next/navigation";
import { login } from "@/app/actions/auth";
import { Field, Form, Submit } from "@/components/form";
import { getSession } from "@/lib/auth";

export const metadata = { title: "Connexion" };

export default async function Connexion({ searchParams }: { searchParams: Promise<{ erreur?: string; deconnecte?: string }> }) {
  if (await getSession()) redirect("/espace");
  const { erreur, deconnecte } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-bold text-navy">Connexion</h1>
      <p className="mt-1 mb-6 text-sm text-slate-500">Accédez à votre espace personnel.</p>
      {deconnecte && (
        <p role="status" className="mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">Vous êtes déconnecté. À bientôt !</p>
      )}
      {erreur === "lien" && (
        <p className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">Ce lien a expiré ou n&apos;est plus valide. Refaites une demande.</p>
      )}
      <Form action={login} className="space-y-4">
        <Field name="identifier" label="Adresse e-mail ou identifiant" autoComplete="username" placeholder="ex. awa.diop ou nom@exemple.sn" />
        <Field name="password" label="Mot de passe" type="password" autoComplete="current-password" />
        <div className="flex items-center justify-between text-sm">
          <label className="flex items-center gap-2 text-slate-700">
            <input type="checkbox" name="remember" defaultChecked className="h-4 w-4 rounded border-slate-300 accent-navy" />
            Rester connecté
          </label>
          <Link href="/mot-de-passe-oublie" className="link">Mot de passe oublié ?</Link>
        </div>
        <Submit className="btn-primary w-full">Se connecter</Submit>
      </Form>
      <div className="mt-8 rounded-2xl bg-sky-50 p-4 text-sm ring-1 ring-sky-100">
        <p className="font-semibold text-navy">Pas encore de compte ?</p>
        <p className="mt-1 text-slate-600">Choisissez votre espace : vous pourrez y créer votre compte avec les accès remis par l&apos;établissement, ou inscrire votre établissement.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/espaces/parent" className="btn-secondary btn-sm">Espace parent</Link>
          <Link href="/espaces/eleve" className="btn-secondary btn-sm">Espace élève</Link>
          <Link href="/espaces/etablissement" className="btn-secondary btn-sm">Espace établissement</Link>
        </div>
      </div>
    </>
  );
}
