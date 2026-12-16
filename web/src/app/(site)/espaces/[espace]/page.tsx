import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, Home, BookOpenCheck, Briefcase, Building2, GraduationCap, HeartHandshake, KeyRound, LogIn, ShieldCheck, UserPlus, type LucideIcon } from "lucide-react";
import { activateAccount, login } from "@/app/actions/auth";
import { Field, Form, Submit } from "@/components/form";
import { getSession } from "@/lib/auth";

type Cfg = { g: string; title: string; eyebrow: string; subtitle: string; icon: LucideIcon; idHint: string; who: string };
const SPACES: Record<string, Cfg> = {
  parent: {
    g: "from-[#2563EB] to-[#7C5CFF]", title: "Espace parent", eyebrow: "Familles", icon: HeartHandshake, who: "parent",
    subtitle: "Notes, absences, emploi du temps, devoirs et informations de l'école : suivez la scolarité de vos enfants.",
    idHint: "Votre adresse e-mail ou l'identifiant remis par l'école (ex. fatou.diop).",
  },
  eleve: {
    g: "from-[#19C3B1] to-[#2563EB]", title: "Espace élève", eyebrow: "Élèves", icon: GraduationCap, who: "élève",
    subtitle: "Tes notes, ton emploi du temps, le travail à faire et les cours en ligne de ta classe.",
    idHint: "Ton identifiant (ex. awa.diop) ou ton adresse e-mail.",
  },
  etablissement: {
    g: "from-[#E11D2E] to-[#F97316]", title: "Espace établissement", eyebrow: "Direction · Administration · Enseignants", icon: Building2, who: "membre du personnel",
    subtitle: "L'espace de travail de l'équipe : choisissez d'abord votre profil.",
    idHint: "Votre adresse e-mail professionnelle ou l'identifiant remis par l'établissement.",
  },
};
const PROFILS: Record<string, { label: string; text: string; icon: LucideIcon }> = {
  direction: { label: "Direction de l'établissement", text: "Proviseur, principal, directeur des études : vous pilotez l'établissement et pouvez l'inscrire.", icon: Building2 },
  administration: { label: "Membre de l'administration", text: "Secrétariat, surveillance générale, intendance, censeur : vous gérez les élèves et la vie scolaire.", icon: Briefcase },
  enseignant: { label: "Enseignant", text: "Vous faites l'appel, saisissez les notes et donnez le travail à vos classes.", icon: BookOpenCheck },
};

export async function generateMetadata({ params }: { params: Promise<{ espace: string }> }) {
  const { espace } = await params;
  return { title: SPACES[espace]?.title ?? "Espace" };
}

export default async function Espace({ params, searchParams }: {
  params: Promise<{ espace: string }>; searchParams: Promise<{ mode?: string; profil?: string }>;
}) {
  const { espace } = await params;
  const cfg = SPACES[espace];
  if (!cfg) notFound();
  if (await getSession()) redirect("/espace");
  const sp = await searchParams;
  const profil = espace === "etablissement" && sp.profil && PROFILS[sp.profil] ? sp.profil : null;
  const mode = sp.mode === "creer" ? "creer" : "connexion";
  const base = `/espaces/${espace}${profil ? `?profil=${profil}&` : "?"}`;
  const Icon = cfg.icon;
  const needProfil = espace === "etablissement" && !profil;

  return (
    <div className="min-h-[80dvh] bg-ink text-white">
      <section className="relative overflow-hidden pt-12 pb-8 sm:pt-16">
        <div aria-hidden className="pointer-events-none absolute -top-40 left-1/3 h-[28rem] w-[28rem] rounded-full bg-crimson/20 blur-[120px]" />
        <div className="relative mx-auto max-w-3xl px-5 text-center">
          <span className={"mx-auto grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br ring-4 ring-white/10 " + cfg.g}><Icon size={28} aria-hidden /></span>
          <p className="mt-5 text-xs font-bold tracking-[.25em] text-crimson uppercase">{cfg.eyebrow}</p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-5xl">{cfg.title}</h1>
          <p className="mx-auto mt-4 max-w-xl text-base text-white/70 sm:text-lg">{cfg.subtitle}</p>
        </div>
      </section>

      <section className="app-dark pb-20">
        <div className="mx-auto max-w-xl px-5">
          {needProfil ? (
            <div className="space-y-3">
              <p className="text-center text-sm font-semibold text-white/80">Je suis…</p>
              {Object.entries(PROFILS).map(([k, p]) => (
                <Link key={k} href={`/espaces/etablissement?profil=${k}`}
                  className="group flex items-center gap-4 rounded-2xl bg-[#0E1A38] p-5 ring-1 ring-white/10 transition hover:ring-crimson">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/10 text-white"><p.icon size={22} aria-hidden /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{p.label}</span>
                    <span className="mt-0.5 block text-sm text-white/60">{p.text}</span>
                  </span>
                  <ArrowRight size={18} aria-hidden className="shrink-0 text-white/40 transition group-hover:translate-x-1 group-hover:text-white" />
                </Link>
              ))}
            </div>
          ) : (
            <>
              {profil && (
                <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-white/5 px-4 py-3 text-sm ring-1 ring-white/10">
                  <span>Profil : <strong>{PROFILS[profil].label}</strong></span>
                  <Link href="/espaces/etablissement" className="inline-flex items-center gap-1 text-white/70 underline-offset-4 hover:text-white hover:underline"><ArrowLeft size={14} aria-hidden /> Changer</Link>
                </div>
              )}
              <div role="tablist" className="grid grid-cols-2 gap-1 rounded-full bg-white/5 p-1 ring-1 ring-white/10">
                <Link role="tab" aria-selected={mode === "connexion"} href={`${base}mode=connexion`}
                  className={"flex items-center justify-center gap-2 rounded-full py-2.5 text-sm font-semibold transition " + (mode === "connexion" ? "bg-crimson text-white" : "text-white/70 hover:text-white")}>
                  <LogIn size={16} aria-hidden /> Se connecter
                </Link>
                <Link role="tab" aria-selected={mode === "creer"} href={`${base}mode=creer`}
                  className={"flex items-center justify-center gap-2 rounded-full py-2.5 text-sm font-semibold transition " + (mode === "creer" ? "bg-crimson text-white" : "text-white/70 hover:text-white")}>
                  <UserPlus size={16} aria-hidden /> Créer un compte
                </Link>
              </div>

              <div className="mt-5 rounded-3xl bg-[#0E1A38] p-6 ring-1 ring-white/10 sm:p-8">
                {mode === "connexion" ? (
                  <Form action={login} className="space-y-4">
                    <input type="hidden" name="espace" value={espace} />
                    {profil && <input type="hidden" name="profil" value={profil} />}
                    <Field name="identifier" label="Adresse e-mail ou identifiant" autoComplete="username" hint={cfg.idHint} />
                    <Field name="password" label="Mot de passe" type="password" autoComplete="current-password" />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <label className="flex items-center gap-2 text-white/75">
                        <input type="checkbox" name="remember" defaultChecked className="h-4 w-4 accent-[#E11D2E]" /> Rester connecté
                      </label>
                      <Link href="/mot-de-passe-oublie" className="text-white/75 underline underline-offset-4 hover:text-white">Mot de passe oublié ?</Link>
                    </div>
                    <Submit className="btn w-full rounded-full bg-[#E11D2E] py-3.5 text-base font-bold text-white hover:brightness-110">Entrer dans mon espace</Submit>
                    <p className="text-center text-sm text-white/60">Première connexion ? <Link href={`${base}mode=creer`} className="font-semibold text-white underline underline-offset-4">Créer mon compte</Link></p>
                  </Form>
                ) : (
                  <>
                    {profil === "direction" && (
                      <div className="mb-6 rounded-2xl bg-gradient-to-br from-[#16244F] to-[#3B0A14] p-5 ring-1 ring-white/10">
                        <p className="font-bold">Votre établissement n&apos;est pas encore inscrit ?</p>
                        <p className="mt-1 text-sm text-white/70">Créez son espace vous-même, avec une période d&apos;essai gratuite : vous en serez l&apos;administrateur.</p>
                        <Link href="/inscription/ecole" className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-ink hover:bg-white/90">Inscrire mon établissement <ArrowRight size={16} aria-hidden /></Link>
                        <p className="mt-5 border-t border-white/10 pt-4 text-sm text-white/70">Votre établissement est déjà inscrit et l&apos;administration vous a remis des accès ? Activez votre compte ci-dessous.</p>
                      </div>
                    )}
                    <div className="mb-5 flex gap-3 rounded-2xl bg-white/5 p-4 text-sm text-white/75 ring-1 ring-white/10">
                      <KeyRound size={18} aria-hidden className="mt-0.5 shrink-0 text-crimson" />
                      <p>
                        Votre compte de {cfg.who} est ouvert par l&apos;établissement, qui vous remet un <strong className="text-white">identifiant</strong> et un <strong className="text-white">mot de passe provisoire</strong>.
                        Saisissez-les ici et choisissez votre propre mot de passe : votre compte est prêt.
                      </p>
                    </div>
                    <Form action={activateAccount} className="space-y-4">
                      <input type="hidden" name="espace" value={espace} />
                      {profil && <input type="hidden" name="profil" value={profil} />}
                      <Field name="identifier" label="Identifiant ou adresse e-mail" autoComplete="username" hint={cfg.idHint} />
                      <Field name="temp" label="Mot de passe provisoire" type="password" autoComplete="one-time-code" />
                      <Field name="password" label="Mon nouveau mot de passe" type="password" autoComplete="new-password" hint="8 caractères minimum, avec une lettre et un chiffre." />
                      <Field name="confirm" label="Confirmer le mot de passe" type="password" autoComplete="new-password" />
                      <Submit className="btn w-full rounded-full bg-[#E11D2E] py-3.5 text-base font-bold text-white hover:brightness-110">Créer mon compte</Submit>
                    </Form>
                    <p className="mt-5 text-sm text-white/60">
                      Vous n&apos;avez rien reçu ? Demandez vos accès au secrétariat de {espace === "etablissement" ? "votre établissement" : "l'école"}.
                    </p>
                  </>
                )}
              </div>
              <p className="mt-6 flex items-start justify-center gap-2 text-center text-xs text-white/50">
                <ShieldCheck size={14} aria-hidden className="mt-0.5 shrink-0" />
                Chaque espace est réservé à son public : un compte {cfg.who} n&apos;ouvre que l&apos;{cfg.title}.
              </p>
            </>
          )}
          <div className="mt-8 flex flex-wrap justify-center gap-2 text-sm">
            <Link href="/" className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-white/70 ring-1 ring-white/15 hover:bg-white/10 hover:text-white"><Home size={14} aria-hidden /> Accueil</Link>
            {Object.entries(SPACES).filter(([k]) => k !== espace).map(([k, c]) => (
              <Link key={k} href={`/espaces/${k}`} className="rounded-full px-4 py-2 text-white/70 ring-1 ring-white/15 hover:bg-white/10 hover:text-white">{c.title}</Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
