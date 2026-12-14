import Link from "next/link";
import { ArrowRight, Check, ClipboardCheck, FolderOpen, Fingerprint, LineChart, Lock, MessagesSquare, ScrollText, Scale, Users, Wallet } from "lucide-react";
import { Float, Reveal, Stagger, StaggerItem } from "@/components/motion";
import { DistanceBand, MobileSection, SenegalSchools } from "@/components/photos";
import { SectionNav } from "@/components/quick-nav";
import { ProductTabs } from "@/components/product-tabs";
import { CtaBand, Glow, ProductFrame, SectionTitle } from "@/components/site";
import { fmtXof } from "@/lib/format";
import { publicPlans } from "@/lib/plans";
import { MODULES, PROBLEMS } from "@/lib/site-content";

export const metadata = { title: { absolute: "ÉcoleConnect · L'école de demain commence aujourd'hui" } };

const ICONS = [FolderOpen, MessagesSquare, LineChart, ClipboardCheck, Wallet];

export default async function Home() {
  const plans = await publicPlans();
  return (
    <>
      {/* HERO */}
      <section className="relative overflow-hidden bg-night text-white">
        <Glow />
        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 pt-16 pb-24 lg:grid-cols-[1.05fr_1fr] lg:pt-24">
          <Stagger>
            <StaggerItem><p className="inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1 text-xs text-white/80 ring-1 ring-white/15">
              <span className="h-1.5 w-1.5 rounded-full bg-turquoise" /> Plateforme de gestion scolaire · Sénégal
            </p></StaggerItem>
            <StaggerItem><h1 className="mt-6 text-4xl leading-[1.08] font-bold tracking-tight sm:text-6xl">
              L&apos;école de demain <span className="text-gradient">commence aujourd&apos;hui.</span>
            </h1></StaggerItem>
            <StaggerItem><p className="mt-6 max-w-xl text-lg text-white/70">
              Gérez votre établissement, suivez les performances de vos élèves et connectez parents, enseignants et administration sur une seule plateforme.
            </p></StaggerItem>
            <StaggerItem><div className="mt-9 flex flex-wrap gap-3">
              <Link href="#decouvrir" className="rounded-full bg-white px-6 py-3.5 font-semibold text-night hover:bg-sky-100">Découvrir ÉcoleConnect</Link>
              <Link href="/contact?type=demo" className="rounded-full bg-electric hover:bg-[#1D4ED8] px-6 py-3.5 font-semibold shadow-lg shadow-electric/30 hover:brightness-110">Demander une démonstration</Link>
              <Link href="/inscription" className="rounded-full px-6 py-3.5 font-semibold text-white ring-1 ring-white/25 hover:bg-white/10">Créer un compte</Link>
            </div></StaggerItem>
            <StaggerItem><ul className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/60">
              <li className="flex items-center gap-1.5"><Check size={15} className="text-turquoise" aria-hidden />Données isolées par établissement</li><li className="flex items-center gap-1.5"><Check size={15} className="text-turquoise" aria-hidden />Pensé pour le téléphone</li><li className="flex items-center gap-1.5"><Check size={15} className="text-turquoise" aria-hidden />En français</li>
            </ul></StaggerItem>
          </Stagger>
          <div className="relative">
            <Reveal delay={0.2} y={40}><ProductFrame src="/site/admin.jpg" alt="Tableau de bord de l'administration (données de démonstration)" /></Reveal>
            <Float delay={0.5} className="absolute -bottom-10 -left-6 hidden w-40 overflow-hidden rounded-[1.4rem] shadow-2xl ring-4 ring-night sm:block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/site/parent.jpg" alt="Espace parent sur téléphone" className="block w-full" />
            </Float>
            <Float delay={0.9} distance={8} className="glass absolute -top-5 -right-3 hidden rounded-2xl px-4 py-3 text-sm sm:block">
              <p className="text-xs text-white/60">Espace parent</p><p className="font-semibold">2 enfants suivis</p>
            </Float>
          </div>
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

      <SectionNav links={[
        { id: "ecoles", label: "Écoles du Sénégal" }, { id: "decouvrir", label: "Le constat" }, { id: "plateforme", label: "La plateforme" },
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
              <StaggerItem hover key={p.pb} className={(i < 2 ? "lg:col-span-3 " : "lg:col-span-2 ") + "group rounded-3xl bg-white/80 p-7 shadow-sm ring-1 ring-slate-200 backdrop-blur transition-shadow duration-200 hover:shadow-xl"}>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-electric/10 to-turquoise/10 text-electric">{(() => { const I = ICONS[i]; return <I size={22} aria-hidden />; })()}</div>
                <p className="mt-5 text-sm font-medium text-slate-500">{p.pb}</p>
                <p className="mt-2 text-lg font-semibold text-night">{p.sol}</p>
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
            subtitle="La plateforme traite des données de mineurs. La sécurité est appliquée directement dans la base de données, pas seulement dans l'interface." />
          <Stagger as="ul" className="grid gap-4 sm:grid-cols-2">
            {[
              ["Isolement strict", "Un établissement ne peut jamais consulter les données d'un autre."],
              ["Rôles et permissions", "Un parent ne voit que ses enfants, un enseignant que ses classes."],
              ["Traçabilité", "Les actions sensibles sont enregistrées dans un journal non modifiable."],
              ["Cadre légal", "Conception compatible avec la loi n° 2008-12 et les formalités auprès de la CDP."],
            ].map(([t, d]) => (
              <StaggerItem as="li" key={t} className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
                <Lock size={18} className="text-electric" aria-hidden />
                <p className="mt-2 font-semibold text-night">{t}</p><p className="mt-1 text-sm text-slate-600">{d}</p>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      {/* TARIFS (aperçu dynamique) */}
      <section id="tarifs" className="py-24">
        <div className="mx-auto max-w-7xl px-5">
          <SectionTitle eyebrow="Tarifs" title="Un abonnement par établissement" subtitle="L'accès des parents et des élèves est toujours inclus, sans frais individuels." />
          <Stagger className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {plans.map((p) => (
              <StaggerItem hover key={p.id} className={"rounded-3xl p-6 ring-1 " + (p.highlighted ? "bg-night text-white ring-night" : "ring-slate-200")}>
                <p className={"font-semibold " + (p.highlighted ? "text-turquoise" : "text-electric")}>{p.name}</p>
                <p className="mt-3 text-3xl font-bold">{p.monthly_price_xof == null ? "Sur devis" : fmtXof(p.monthly_price_xof)}</p>
                {p.monthly_price_xof != null && <p className={"text-sm " + (p.highlighted ? "text-white/60" : "text-slate-500")}>par mois</p>}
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
