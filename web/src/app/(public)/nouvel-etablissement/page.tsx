import Link from "next/link";
import { redirect } from "next/navigation";
import { submitLead } from "@/app/(site)/actions";
import { Field, Form, Submit } from "@/components/form";
import { getSession } from "@/lib/auth";

export const metadata = { title: "Nouvel établissement" };

/** Demande d'ouverture d'un établissement : rien n'est créé tant que le Super Administrateur ne l'a pas validée. */
export default async function NouvelEtablissement() {
  if (await getSession()) redirect("/espace");
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight text-white">Nouvel établissement</h1>
      <p className="mt-2 mb-5 text-sm text-slate-600">Réservé à la direction. Votre demande est étudiée, puis nous vous contactons pour vous remettre vos accès.</p>
      <Form action={submitLead} resetOnSuccess className="space-y-4">
        <input type="hidden" name="kind" value="inscription" />
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
        <Field name="school_name" label="Nom de l'établissement" autoComplete="organization" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="school_type" label="Type">
            <select id="f-school_type" name="school_type" defaultValue="lycee" className="input">
              <option value="college">Collège</option><option value="lycee">Lycée</option><option value="superieur">Université, institut</option>
              <option value="formation_pro">Formation professionnelle</option><option value="autre">Autre école</option>
            </select>
          </Field>
          <Field name="city" label="Ville" autoComplete="address-level2" />
          <Field name="contact_name" label="Votre nom" autoComplete="name" />
          <Field name="contact_role" label="Votre fonction" autoComplete="organization-title" />
          <Field name="phone" label="Téléphone" type="tel" autoComplete="tel" />
          <Field name="email" label="Adresse e-mail" type="email" autoComplete="email" />
        </div>
        <Field name="consent" label="Accord">
          <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" name="consent" className="mt-0.5 h-4 w-4 accent-electric" />J&apos;accepte que ces informations servent à traiter ma demande.</label>
        </Field>
        <Submit className="btn-primary w-full py-3 text-base">Envoyer ma demande</Submit>
      </Form>
      <Link href="/" className="link mt-5 inline-block text-sm">← Retour à la connexion</Link>
    </>
  );
}
