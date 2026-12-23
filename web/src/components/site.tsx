import { BackButton } from "./back-button";
import { LogoutButton } from "./logout-button";
import Link from "next/link";
import { Reveal } from "./motion";
import { Logo } from "./ui";
import { AutoCloseDetails } from "./auto-close-details";

const YEAR = new Date().getFullYear();

export const NAV_SITE = [
  { href: "/fonctionnalites", label: "Fonctionnalités" },
  { href: "/pour-qui", label: "Pour qui ?" },
  { href: "/tarifs", label: "Tarifs" },
  { href: "/demo", label: "Démonstration" },
  { href: "/a-propos", label: "À propos" },
  { href: "/contact", label: "Contact" },
];

export const SPACES = [
  { href: "/espaces/parent", label: "Espace parent" },
  { href: "/espaces/eleve", label: "Espace élève" },
  { href: "/espaces/etablissement", label: "Espace établissement" },
];
const NAV_TOP = NAV_SITE.filter((n) => n.href !== "/demo" && n.href !== "/a-propos");

export function SiteHeader({ loggedIn }: { loggedIn: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-night/80 text-white backdrop-blur-lg">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3">
        <div className="flex items-center gap-3">
          <BackButton home="/" className="bg-white/10 p-2 text-white ring-1 ring-white/20 hover:bg-white/20 min-[400px]:px-3.5" labelClassName="hidden min-[400px]:inline" />
          <Link href="/" aria-label="Accueil ÉcoleConnect"><Logo light size={34} /></Link>
        </div>
        <nav className="hidden items-center gap-6 whitespace-nowrap text-sm text-white/75 xl:flex">
          <Link href="/" className="transition hover:text-white">Accueil</Link>
          {NAV_TOP.map((n) => <Link key={n.href} href={n.href} className="transition hover:text-white">{n.label}</Link>)}
        </nav>
        <div className="hidden items-center gap-2 whitespace-nowrap xl:flex">
          {loggedIn ? (
            <Link href="/espace" className="rounded-full px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/30 hover:bg-white/10">Mon espace</Link>
          ) : SPACES.map((n) => (
            <Link key={n.href} href={n.href} className="rounded-full px-3.5 py-2 text-sm font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/10">{n.label}</Link>
          ))}
          {loggedIn && <LogoutButton className="rounded-full px-3 py-2 text-sm font-semibold text-white/80 hover:text-white" />}
          <Link href="/demo" className="ml-1 rounded-full bg-crimson px-5 py-2.5 text-sm font-semibold shadow-lg shadow-crimson/30 transition hover:brightness-110">Essayer la démo</Link>
        </div>
        <AutoCloseDetails className="relative xl:hidden">
          <summary className="cursor-pointer list-none rounded-lg bg-white/10 px-3 py-2 text-sm">Menu</summary>
          <div className="absolute right-0 mt-2 max-h-[80dvh] w-72 overflow-y-auto rounded-2xl bg-night p-3 shadow-2xl ring-1 ring-white/10">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-white/45">{loggedIn ? "Mon compte" : "Mon espace"}</p>
            {loggedIn ? (
              <Link href="/espace" className="block rounded-lg px-3 py-2 text-sm font-semibold hover:bg-white/10">Mon espace</Link>
            ) : SPACES.map((n) => <Link key={n.href} href={n.href} className="block rounded-lg px-3 py-2 text-sm font-semibold hover:bg-white/10">{n.label}</Link>)}
            {loggedIn && <LogoutButton className="px-3 py-2 text-sm font-semibold" />}
            <p className="mt-2 border-t border-white/10 px-3 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-white/45">Découvrir</p>
            <Link href="/" className="block rounded-lg px-3 py-2 text-sm hover:bg-white/10">Accueil</Link>
            {NAV_SITE.map((n) => <Link key={n.href} href={n.href} className="block rounded-lg px-3 py-2 text-sm hover:bg-white/10">{n.label}</Link>)}
            <Link href="/demo" className="mt-2 block rounded-full bg-crimson px-4 py-2.5 text-center text-sm font-semibold">Essayer la démo</Link>
          </div>
        </AutoCloseDetails>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="bg-night text-white/60">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 md:grid-cols-5">
        <div className="md:col-span-2">
          <Logo light />
          <p className="mt-4 max-w-sm text-sm">La solution numérique qui simplifie la gestion scolaire et rapproche les écoles des familles.</p>
          <p className="mt-4 max-w-sm text-xs text-white/40">
            Conçu dans le respect de la loi sénégalaise n° 2008-12 sur la protection des données personnelles.
            ÉcoleConnect complète les outils du ministère (dont SIMEN) et ne prétend pas les remplacer.
          </p>
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold text-white">Produit</p>
          {NAV_SITE.slice(0, 4).map((n) => <Link key={n.href} href={n.href} className="block hover:text-white">{n.label}</Link>)}
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold text-white">Pour qui ?</p>
          <Link href="/pour-qui/administration" className="block hover:text-white">Administrations</Link>
          <Link href="/pour-qui/enseignants" className="block hover:text-white">Enseignants</Link>
          <Link href="/pour-qui/parents" className="block hover:text-white">Parents</Link>
          <Link href="/pour-qui/eleves" className="block hover:text-white">Élèves</Link>
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold text-white">Entreprise</p>
          <Link href="/a-propos" className="block hover:text-white">À propos</Link>
          <Link href="/securite" className="block hover:text-white">Sécurité des données</Link>
          <Link href="/contact" className="block hover:text-white">Contact</Link>
          <Link href="/connexion" className="block hover:text-white">Espace établissement</Link>
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-white/40">© {YEAR} ÉcoleConnect · Dakar, Sénégal</div>
    </footer>
  );
}

/** Capture réelle de l'application dans un cadre de navigateur. */
export function ProductFrame({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  return (
    <div className={"overflow-hidden rounded-2xl bg-white/5 shadow-2xl shadow-black/40 ring-1 ring-white/15 " + className}>
      <div className="flex items-center gap-1.5 bg-white/10 px-3 py-2">
        <span className="h-2.5 w-2.5 rounded-full bg-red-400/80" /><span className="h-2.5 w-2.5 rounded-full bg-amber-300/80" /><span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
        <span className="ml-3 truncate rounded-md bg-white/10 px-3 py-0.5 text-[10px] text-white/60">app.ecoleconnect.sn</span>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} loading="lazy" className="block w-full" />
    </div>
  );
}

export function SectionTitle({ eyebrow, title, subtitle, dark = false, center = true, children }: { eyebrow?: string; title: React.ReactNode; subtitle?: string; dark?: boolean; center?: boolean; children?: React.ReactNode }) {
  return (
    <Reveal className={(center ? "mx-auto text-center " : "") + "max-w-3xl"}>
      {eyebrow && <p className={"text-xs font-semibold tracking-[.2em] uppercase " + (dark ? "text-turquoise" : "text-electric")}>{eyebrow}</p>}
      <h2 className={"mt-3 text-2xl font-semibold tracking-tight sm:text-4xl sm:font-bold " + (dark ? "text-white" : "text-night")}>{title}</h2>
      {subtitle && <p className={"mt-3 text-base sm:text-lg " + (dark ? "text-white/70" : "text-slate-600")}>{subtitle}</p>}
      {children}
    </Reveal>
  );
}

export function PageHero({ eyebrow, title, subtitle }: { eyebrow: string; title: React.ReactNode; subtitle: string }) {
  return (
    <section className="relative overflow-hidden bg-night pt-20 pb-24 text-white">
      <Glow />
      <div className="relative mx-auto max-w-4xl px-5 text-center">
        <Reveal><p className="text-xs font-semibold tracking-[.2em] text-turquoise uppercase">{eyebrow}</p></Reveal>
        <Reveal delay={0.08}><h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-5xl sm:font-bold">{title}</h1></Reveal>
        <Reveal delay={0.16}><p className="mx-auto mt-4 max-w-2xl text-base text-white/65 sm:text-lg">{subtitle}</p></Reveal>
      </div>
    </section>
  );
}

export function Glow() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="absolute -top-40 left-1/4 h-[32rem] w-[32rem] rounded-full bg-electric/30 blur-[120px]" />
      <div className="absolute top-20 -right-20 h-96 w-96 rounded-full bg-violet/15 blur-[120px]" />
      <div className="absolute -bottom-40 left-0 h-80 w-80 rounded-full bg-turquoise/20 blur-[120px]" />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,.04)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
    </div>
  );
}

export function CtaBand() {
  return (
    <section className="relative overflow-hidden bg-night py-20 text-white">
      <Glow />
      <Reveal className="relative mx-auto max-w-3xl px-5 text-center">
        <h2 className="text-3xl font-bold sm:text-4xl">Prêt à connecter votre établissement ?</h2>
        <p className="mt-4 text-white/70">Entrez dans la démonstration en un clic, sans compte. Une question ? L&apos;équipe vous répond.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/demo" className="rounded-full bg-crimson px-7 py-3.5 font-semibold shadow-lg shadow-crimson/30 hover:brightness-110">Essayer la démo maintenant</Link>
          <Link href="/contact" className="rounded-full bg-white/10 px-7 py-3.5 font-semibold ring-1 ring-white/20 hover:bg-white/15">Parler à l&apos;équipe</Link>
          <Link href="/tarifs" className="rounded-full bg-white/10 px-7 py-3.5 font-semibold ring-1 ring-white/20 hover:bg-white/15">Voir les tarifs</Link>
        </div>
      </Reveal>
    </section>
  );
}

export function StatusPill({ status }: { status: "disponible" | "en_developpement" }) {
  return status === "disponible"
    ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">● Disponible</span>
    : <span className="inline-flex items-center gap-1 rounded-full bg-violet/10 px-2.5 py-0.5 text-xs font-medium text-violet ring-1 ring-violet/20">◐ En développement</span>;
}
