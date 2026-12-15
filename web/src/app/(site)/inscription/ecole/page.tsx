import Link from "next/link";
import { CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import { signUpSchool } from "@/app/actions/inscription";
import { Field, Form, Submit } from "@/components/form";
import { publicPlans } from "@/lib/plans";

export const metadata = { title: "Inscrire mon établissement", description: "Créez l'espace de votre école en quelques minutes, avec une période d'essai gratuite." };

const POINTS = [
  { icon: Clock, text: "Votre espace est prêt en 3 minutes, sans attendre un rendez-vous." },
  { icon: CheckCircle2, text: "Période d'essai gratuite, sans engagement ni moyen de paiement." },
  { icon: ShieldCheck, text: "Vos données restent à votre établissement, isolées des autres écoles." },
];

export default async function InscriptionEcole({ searchParams }: { searchParams: Promise<{ formule?: string }> }) {
  const { formule } = await searchParams;
  const plans = (await publicPlans()).filter((p) => p.monthly_price_xof != null);
  return (
    <div className="bg-ink text-white">
      <section className="relative overflow-hidden pt-14 pb-8 sm:pt-20">
        <div aria-hidden className="pointer-events-none absolute -top-40 left-1/3 h-[28rem] w-[28rem] rounded-full bg-crimson/20 blur-[120px]" />
        <div className="relative mx-auto max-w-4xl px-5 text-center">
          <p className="text-xs font-bold tracking-[.25em] text-crimson uppercase">Essai gratuit</p>
          <h1 className="mt-4 text-4xl font-extrabold tracking-tight uppercase sm:text-6xl">Inscrivez votre école</h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-white/70">Vous dirigez un établissement ? Créez son espace ÉcoleConnect vous-même, puis ajoutez vos classes, vos enseignants et vos élèves.</p>
        </div>
      </section>
      <section className="app-dark pb-24">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-5 lg:grid-cols-[1fr_320px]">
          <div className="min-w-0 rounded-3xl bg-[#0E1A38] p-6 ring-1 ring-white/10 sm:p-8">
            <Form action={signUpSchool} className="grid gap-4 sm:grid-cols-2">
              <p className="text-xs font-bold tracking-widest text-white/50 uppercase sm:col-span-2">Votre établissement</p>
              <Field name="school_name" label="Nom de l'établissement" required className="sm:col-span-2" />
              <Field name="school_type" label="Type d'établissement">
                <select id="f-school_type" name="school_type" className="input" defaultValue="lycee">
                  <option value="college">Collège</option><option value="lycee">Lycée</option><option value="superieur">Enseignement supérieur</option>
                  <option value="formation_pro">Formation professionnelle</option><option value="autre">Autre</option>
                </select>
              </Field>
              <Field name="city" label="Ville" defaultValue="Dakar" />
              <Field name="plan" label="Formule après l'essai" className="sm:col-span-2" hint="Vous pourrez la changer à tout moment.">
                <select id="f-plan" name="plan" className="input" defaultValue={plans.some((p) => p.code === formule) ? formule : "petit"}>
                  {plans.map((p) => <option key={p.code} value={p.code}>{p.name} · {p.monthly_price_xof!.toLocaleString("fr-FR")} FCFA / mois</option>)}
                </select>
              </Field>
              <p className="mt-2 text-xs font-bold tracking-widest text-white/50 uppercase sm:col-span-2">Vous, le responsable</p>
              <Field name="civility" label="Civilité">
                <select id="f-civility" name="civility" className="input" defaultValue="">
                  <option value="" disabled>Choisir…</option><option value="M">Monsieur</option><option value="Mme">Madame</option>
                </select>
              </Field>
              <Field name="full_name" label="Prénom et nom" required autoComplete="name" />
              <Field name="title" label="Fonction" placeholder="Proviseur, directeur…" />
              <Field name="phone" label="Téléphone" type="tel" required placeholder="77 123 45 67" autoComplete="tel" />
              <Field name="email" label="Adresse e-mail" type="email" required autoComplete="email" hint="Un lien de confirmation y sera envoyé." />
              <Field name="password" label="Mot de passe" type="password" required autoComplete="new-password" hint="8 caractères minimum, avec une lettre et un chiffre." className="sm:col-span-2" />
              <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
              <Field name="consent" label="" className="sm:col-span-2">
                <label className="flex items-start gap-2 text-sm text-white/70">
                  <input type="checkbox" name="consent" className="mt-1 accent-[#E11D2E]" />
                  <span>J&apos;accepte que ces informations servent à créer et gérer l&apos;espace de mon établissement. Je confirme être habilité à inscrire cet établissement.</span>
                </label>
              </Field>
              <div className="sm:col-span-2"><Submit className="btn w-full rounded-full bg-[#E11D2E] py-3.5 text-base font-bold text-white hover:brightness-110">Créer l&apos;espace de mon école</Submit></div>
            </Form>
          </div>
          <aside className="space-y-4">
            <div className="rounded-3xl bg-white/5 p-6 ring-1 ring-white/10">
              <ul className="space-y-4 text-sm text-white/80">
                {POINTS.map((p) => <li key={p.text} className="flex gap-3"><p.icon className="size-5 shrink-0 text-crimson" />{p.text}</li>)}
              </ul>
            </div>
            <div className="rounded-3xl p-6 text-sm text-white/60 ring-1 ring-white/10">
              Parent, élève ou enseignant ? Votre compte est créé par votre établissement. <Link href="/espaces" className="font-semibold text-white underline">Choisir mon espace</Link>
            </div>
            <Link href="/demo" className="block rounded-3xl p-6 text-sm text-white/60 ring-1 ring-white/10 hover:bg-white/5">
              Pas encore décidé ? <span className="font-semibold text-white">Essayez d&apos;abord la démo →</span>
            </Link>
          </aside>
        </div>
      </section>
    </div>
  );
}
