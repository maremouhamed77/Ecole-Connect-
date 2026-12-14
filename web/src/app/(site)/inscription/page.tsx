import Link from "next/link";
import { ArrowRight, Building2, KeyRound, ShieldCheck, Users } from "lucide-react";
import { PageHero } from "@/components/site";

export const metadata = { title: "Créer un compte" };

export default function Inscription() {
  return (
    <>
      <PageHero eyebrow="Créer un compte" title={<>Comment obtenir <span className="text-gradient">un compte ÉcoleConnect</span></>}
        subtitle="Choisissez votre situation : c'est l'établissement qui s'inscrit, puis il crée les comptes de son équipe, des parents et des élèves." />
      <section className="-mt-12 overflow-x-clip pb-24">
        <div className="relative mx-auto grid max-w-6xl grid-cols-1 gap-6 px-5 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col rounded-3xl bg-white p-7 shadow-xl ring-1 ring-slate-200">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-electric/10 text-electric"><Building2 aria-hidden /></span>
            <h2 className="mt-4 text-xl font-bold text-navy">Je dirige un établissement</h2>
            <p className="mt-2 text-sm text-slate-600">Direction, proviseur, secrétariat : inscrivez votre école, lycée ou université. L&apos;équipe ÉcoleConnect active votre espace et vous envoie vos identifiants d&apos;administrateur.</p>
            <ol className="mt-5 space-y-3 text-sm text-slate-700">
              <li className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-navy text-xs font-bold text-white">1</span>Vous remplissez le formulaire d&apos;inscription (2 minutes).</li>
              <li className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-navy text-xs font-bold text-white">2</span>Nous vous appelons et activons votre établissement.</li>
              <li className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-navy text-xs font-bold text-white">3</span>Vous recevez votre accès administrateur et l&apos;assistant vous guide pour tout configurer.</li>
            </ol>
            <div className="mt-auto pt-6">
              <Link href="/contact?type=inscription" className="btn-primary w-full sm:w-auto">Inscrire mon établissement <ArrowRight size={16} aria-hidden /></Link>
            </div>
          </div>

          <div className="flex min-w-0 flex-col rounded-3xl bg-white p-7 shadow-xl ring-1 ring-slate-200">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-100 text-amber-700"><Users aria-hidden /></span>
            <h2 className="mt-4 text-xl font-bold text-navy">Je suis parent, élève ou enseignant</h2>
            <p className="mt-2 text-sm text-slate-600">Votre compte est créé par votre établissement : il n&apos;y a rien à remplir ici. C&apos;est ce qui garantit que seuls les vrais parents voient les notes de leurs enfants.</p>
            <ul className="mt-5 space-y-3 text-sm text-slate-700">
              <li className="flex gap-3"><KeyRound size={18} aria-hidden className="mt-0.5 shrink-0 text-electric" />Le secrétariat vous remet un <strong>identifiant</strong> et un <strong>mot de passe provisoire</strong> (sur papier, par SMS ou par e-mail).</li>
              <li className="flex gap-3"><ShieldCheck size={18} aria-hidden className="mt-0.5 shrink-0 text-electric" />Une fois connecté, vous choisissez votre propre mot de passe dans « Mon profil ».</li>
              <li className="flex gap-3"><Users size={18} aria-hidden className="mt-0.5 shrink-0 text-electric" />Vous n&apos;avez rien reçu ? Demandez vos accès au secrétariat de l&apos;établissement.</li>
            </ul>
            <div className="mt-auto flex flex-wrap gap-3 pt-6">
              <Link href="/connexion" className="btn-primary">J&apos;ai mes identifiants : me connecter</Link>
              <Link href="/mot-de-passe-oublie" className="btn-secondary">Mot de passe oublié</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
