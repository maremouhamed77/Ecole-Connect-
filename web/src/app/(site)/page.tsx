import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight, Asterisk, ClipboardCheck, FolderOpen, Fingerprint, LineChart, Lock, MessagesSquare, ScrollText, Scale, Users, Wallet } from "lucide-react";
import { Stagger, StaggerItem } from "@/components/motion";
import { HeroCarousel } from "@/components/hero-carousel";
import { DistanceBand, ExploreGrid, MobileSection, PHOTOS, SenegalSchools } from "@/components/photos";
import { SectionNav } from "@/components/quick-nav";
import { ProductTabs } from "@/components/product-tabs";
import { CtaBand, Glow, SectionTitle } from "@/components/site";
import { fmtXof } from "@/lib/format";
import { publicPlans } from "@/lib/plans";
import { MODULES, PROBLEMS } from "@/lib/site-content";

export const metadata = { title: { absolute: "ÉcoleConnect · L'école de demain commence aujourd'hui" } };

const PROBLEM_MODULE = ["eleves", "communication", "notes", "absences", "finances"];
const ICONS = [FolderOpen, MessagesSquare, LineChart, ClipboardCheck, Wallet];

export default async function Home() {
  const plans = await publicPlans();
  return (
    <>
      {/* HERO plein écran : grand titre, une action, photos qui défilent */}
      <section className="relative isolate flex min-h-[calc(100dvh-58px)] overflow-hidden bg-ink text-white">
        <div className="absolute inset-0 lg:left-[47%]">
          <HeroCarousel slides={[
            { src: PHOTOS.etudiant, alt: "Un étudiant avec son ordinateur portable", tag: "Étudiants", caption: "Notes, cours en ligne et devoirs, depuis le téléphone ou l'ordinateur." },
            { src: PHOTOS.classe, alt: "Une enseignante lit avec ses élèves", tag: "Enseignants", caption: "L'appel et les notes en quelques clics, sans cahier." },
            { src: PHOTOS.lecture, alt: "Des élèves lisent ensemble leurs manuels", tag: "Élèves", caption: "L'emploi du temps et le travail à faire toujours à portée de main." },
            { src: PHOTOS.eleves, alt: "Des lycéens en uniforme dans la cour", tag: "Parents", caption: "Absences, notes et informations de l'école en temps réel." },
            { src: PHOTOS.ecole, alt: "Mur peint d'une école au Sénégal", tag: "Établissements", caption: "Public ou privé, du primaire au supérieur, partout au Sénégal." },
          ]} />
          {/* Fondus vers le noir : lisibilité du texte */}
          <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink via-ink/75 to-ink/10 lg:bg-gradient-to-r lg:from-ink lg:via-ink/30 lg:to-transparent" />
          <div aria-hidden className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-ink/80 to-transparent" />
        </div>
        {/* Halo bleu nuit + trait rouge */}
        <div aria-hidden className="pointer-events-none absolute -top-40 -left-40 h-[36rem] w-[36rem] rounded-full bg-electric/25 blur-[140px]" />
        <div aria-hidden className="absolute top-0 bottom-0 left-[47%] hidden w-1 bg-gradient-to-b from-transparent via-crimson to-transparent lg:block" />

        <div className="relative mx-auto flex w-full max-w-7xl flex-col justify-end px-5 pt-24 pb-24 lg:justify-center lg:pb-28">
          <div className="max-w-2xl">
            <div className="animate-fade-up" style={{ animationDelay: "0ms" }}><p className="flex items-center gap-2.5 text-xs font-bold tracking-[0.22em] text-white/80 uppercase">
              <Asterisk size={18} className="text-crimson" aria-hidden /> Gestion scolaire · Fait au Sénégal
            </p></div>
            <div className="animate-fade-up" style={{ animationDelay: "90ms" }}><h1 className="mt-6 text-[3.1rem] leading-[0.92] font-extrabold tracking-[-0.03em] uppercase sm:text-7xl lg:text-[5.1rem] xl:text-[5.6rem]">
              L&apos;école<br />de demain<br /><span className="text-white/90">commence ici</span><span className="text-crimson">.</span>
            </h1></div>
            <div className="animate-fade-up" style={{ animationDelay: "180ms" }}><p className="mt-7 max-w-md text-lg leading-relaxed text-white/75">
              Notes, absences, emplois du temps, cours en ligne.<br />Toute l&apos;école connectée, dans la poche des parents.
            </p></div>
            <div className="animate-fade-up" style={{ animationDelay: "270ms" }}><div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Link href="/contact?type=demo" className="group inline-flex items-center gap-3 rounded-full bg-crimson py-2 pr-2 pl-7 font-semibold text-white shadow-xl shadow-crimson/30 transition duration-200 hover:brightness-110">
                Demander une démonstration
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-ink transition duration-300 group-hover:rotate-45"><ArrowUpRight size={18} aria-hidden /></span>
              </Link>
              <Link href="/inscription" className="font-semibold text-white/85 underline decoration-crimson decoration-2 underline-offset-8 transition hover:text-white">Créer un compte</Link>
            </div></div>
          </div>
          <a href="#explorer" className="absolute bottom-7 left-5 flex items-center gap-2.5 text-xs font-bold tracking-[0.22em] text-white/70 uppercase transition hover:text-white">
            <ArrowDown size={16} className="animate-bounce text-crimson" aria-hidden /> Découvrez l&apos;école connectée
          </a>
        </div>
      </section>

      {/* FAITS PRODUIT (aucun chiffre inventé) */}
      <section className="border-y border-slate-200 bg-white">
        <Stagger as="dl" className="mx-auto grid max-w-7xl grid-cols-2 divide-slate-200 px-5 md:grid-cols-4 md:divide-x">
          {[["5", "espaces dédiés", Users], [String(MODULES.length), "modules de gestion", ScrollText], ["100 %", "en français", Fingerprint], ["Loi 2008-12", "données protégées", Scale]].map(([n, l, I]) => {
            const Icon = I as typeof Users;
            return (
              <StaggerItem key={l as string} className="flex items-center gap-3 px-4 py-6">
                <Icon size={22} className="text-electric" aria-hidden />
                <div><dt className="text-xl font-bold text-night">{n as string}</dt><dd className="text-sm text-slate-500">{l as string}</dd></div>
              </StaggerItem>
            );
          })}
        </Stagger>
      </section>

      <ExploreGrid />
      <SectionNav links={[
        { id: "explorer", label: "Accès rapide" }, { id: "ecoles", label: "Écoles du Sénégal" }, { id: "decouvrir", label: "Le constat" }, { id: "plateforme", label: "La plateforme" },
        { id: "mobile", label: "Sur téléphone" }, { id: "distance", label: "À distance" }, { id: "demarrer", label: "Démarrer" },
        { id: "securite", label: "Sécurité" }, { id: "tarifs", label: "Tarifs" },
      ]} />
      <SenegalSchools />

      {/* PROBLÈMES → RÉPONSES */}
      <section id="decouvrir" className="bg-slate-50 py-24">
        <div className="mx-auto max-w-7xl px-5">
          <SectionTitle eyebrow="Le constat" title="Ce qui complique la vie des établissements" subtitle="Et la réponse qu'apporte ÉcoleConnect à chacun de ces problèmes." />
          <Stagger className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-6">
            {PROBLEMS.map((p, i) => (
              <StaggerItem hover key={p.pb} className={i < 2 ? "lg:col-span-3" : "lg:col-span-2"}>
                <Link href={`/fonctionnalites/${PROBLEM_MODULE[i]}`} className="group flex h-full flex-col rounded-3xl bg-white/80 p-7 shadow-sm ring-1 ring-slate-200 backdrop-blur transition duration-200 hover:shadow-xl hover:ring-electric/40">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-electric/10 to-turquoise/10 text-electric">{(() => { const I = ICONS[i]; return <I size={22} aria-hidden />; })()}</div>
                  <p className="mt-5 text-sm font-medium text-slate-500">{p.pb}</p>
                  <p className="mt-2 flex-1 text-lg font-semibold text-night">{p.sol}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-crimson">Voir la fonctionnalité <ArrowRight size={15} className="transition group-hover:translate-x-1" aria-hidden /></span>
                </Link>
              </StaggerItem>
            ))}
            <StaggerItem className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-gradient-to-br from-navy-600 to-electric p-7 text-white shadow-xl md:col-span-2 lg:col-span-6">
              <div><p className="text-sm text-white/80">Un seul outil</p>
              <p className="mt-1 text-2xl font-bold">Administration, enseignants, parents et élèves connectés.</p></div>
              <Link href="/pour-qui" className="inline-flex rounded-full bg-white/15 px-5 py-2.5 items-center gap-1.5 font-semibold underline-offset-4 hover:underline">Voir pour qui <ArrowRight size={16} aria-hidden /></Link>
            </StaggerItem>
          </Stagger>
        </div>
      </section>

      {/* APERÇU PRODUIT */}
      <section id="plateforme" className="relative overflow-hidden bg-night py-24 text-white">
        <Glow />
        <div className="relative mx-auto max-w-7xl px-5">
          <SectionTitle dark eyebrow="La plateforme" title="Un espace pensé pour chacun" subtitle="Chaque profil a son tableau de bord, ses menus et ses autorisations." />
          <div className="mt-12"><ProductTabs /></div>
        </div>
      </section>

      <MobileSection />
      <DistanceBand />

      {/* COMMENT ÇA MARCHE */}
      <section id="demarrer" className="py-24">
        <div className="mx-auto max-w-7xl px-5">
          <SectionTitle eyebrow="Démarrer" title="De la démonstration à la rentrée" />
          <Stagger as="ol" className="mt-14 grid gap-6 md:grid-cols-4">
            {[
              ["Demande", "Vous demandez une démonstration ou une inscription depuis ce site."],
              ["Démonstration", "Nous vous présentons la plateforme et répondons à vos questions."],
              ["Configuration", "Un assistant guide la création des classes, matières, enseignants et l'import des élèves."],
              ["Utilisation", "Enseignants, parents et élèves reçoivent leurs accès."],
            ].map(([t, d], i) => (
              <StaggerItem as="li" hover key={t} className="relative rounded-3xl bg-white p-6 ring-1 ring-slate-200">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-night font-bold text-white">{i + 1}</span>
                <p className="mt-4 text-lg font-semibold text-night">{t}</p>
                <p className="mt-2 text-sm text-slate-600">{d}</p>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      {/* SÉCURITÉ */}
      <section id="securite" className="bg-slate-50 py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 lg:grid-cols-2">
          <SectionTitle center={false} eyebrow="Confiance" title="Les données de vos élèves restent les vôtres"
            subtitle="La plateforme traite des données de mineurs. La sécurité est appliquée directement dans la base de données, pas seulement dans l'interface." >
            <Link href="/securite" className="mt-6 inline-flex items-center gap-2 rounded-full bg-night px-5 py-3 font-semibold text-white transition hover:bg-navy-700">Tout voir, avec les preuves <ArrowRight size={16} aria-hidden /></Link>
          </SectionTitle>
          <Stagger as="ul" className="grid gap-4 sm:grid-cols-2">
            {[
              ["isolement", "Isolement strict", "Un établissement ne peut jamais consulter les données d'un autre."],
              ["roles", "Rôles et permissions", "Un parent ne voit que ses enfants, un enseignant que ses classes."],
              ["tracabilite", "Traçabilité", "Les actions sensibles sont enregistrées dans un journal non modifiable."],
              ["cadre-legal", "Cadre légal", "Conception compatible avec la loi n° 2008-12 et les formalités auprès de la CDP."],
            ].map(([id, t, d]) => (
              <StaggerItem as="li" hover key={t}>
                <Link href={`/securite#${id}`} className="group flex h-full flex-col rounded-2xl bg-white p-5 ring-1 ring-slate-200 transition duration-200 hover:shadow-lg hover:ring-electric/40">
                  <Lock size={18} className="text-electric" aria-hidden />
                  <p className="mt-2 font-semibold text-night">{t}</p><p className="mt-1 flex-1 text-sm text-slate-600">{d}</p>
                  <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-crimson">Voir les preuves <ArrowRight size={15} className="transition group-hover:translate-x-1" aria-hidden /></span>
                </Link>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      {/* TARIFS (aperçu dynamique) */}
      <section id="tarifs" className="py-24">
        <div className="mx-auto max-w-7xl px-5">
          <SectionTitle eyebrow="Tarifs" title="Un abonnement par établissement" subtitle="De 50 000 à 250 000 FCFA par mois selon la taille. L'accès des parents et des élèves est toujours inclus, sans frais individuels." />
          <Stagger className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {plans.map((p) => (
              <StaggerItem hover key={p.id}>
                <Link href="/tarifs" className={"group block h-full rounded-3xl p-6 ring-1 transition hover:shadow-lg " + (p.highlighted ? "bg-night text-white ring-night" : "ring-slate-200 hover:ring-electric/40")}>
                  <p className={"font-semibold " + (p.highlighted ? "text-turquoise" : "text-electric")}>{p.name}</p>
                  <p className="mt-3 text-3xl font-bold">{p.monthly_price_xof == null ? "Sur devis" : fmtXof(p.monthly_price_xof)}</p>
                  <p className={"text-sm " + (p.highlighted ? "text-white/60" : "text-slate-500")}>{p.monthly_price_xof != null ? "par mois · " : ""}{p.max_students ? `jusqu'à ${p.max_students} élèves` : "élèves illimités"}</p>
                  <span className={"mt-4 inline-flex items-center gap-1 text-sm font-semibold " + (p.highlighted ? "text-white" : "text-crimson")}>Voir le détail <ArrowRight size={15} className="transition group-hover:translate-x-1" aria-hidden /></span>
                </Link>
              </StaggerItem>
            ))}
          </Stagger>
          <div className="mt-8 text-center"><Link href="/tarifs" className="font-semibold text-electric hover:underline">Comparer les formules →</Link></div>
        </div>
      </section>
      <CtaBand />
    </>
  );
}
