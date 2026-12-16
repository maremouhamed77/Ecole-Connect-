import Link from "next/link";
import { ArrowRight, Building2, GraduationCap, HeartHandshake } from "lucide-react";

export const metadata = { title: "Choisir mon espace", description: "Espace parent, espace élève ou espace établissement : chacun son entrée." };

const CARDS = [
  { href: "/espaces/parent", title: "Espace parent", text: "Suivre les notes, absences et devoirs de mes enfants.", icon: HeartHandshake, g: "from-[#8B5CF6] to-[#4C1D95]" },
  { href: "/espaces/eleve", title: "Espace élève", text: "Mes notes, mon emploi du temps, le travail à faire.", icon: GraduationCap, g: "from-[#38BDF8] to-[#0B4A8B]" },
  { href: "/espaces/etablissement", title: "Espace établissement", text: "Direction, administration et enseignants.", icon: Building2, g: "from-[#FB923C] to-[#065F46]" },
];

export default function Espaces() {
  return (
    <div className="min-h-[80dvh] bg-ink text-white">
      <section className="relative overflow-hidden pt-14 pb-10 sm:pt-20">
        <div aria-hidden className="pointer-events-none absolute -top-40 left-1/3 h-[28rem] w-[28rem] rounded-full bg-crimson/20 blur-[120px]" />
        <div className="relative mx-auto max-w-3xl px-5 text-center">
          <p className="text-xs font-bold tracking-[.25em] text-crimson uppercase">Mon espace</p>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-5xl">Qui êtes-vous ?</h1>
          <p className="mx-auto mt-4 max-w-xl text-base text-white/70 sm:text-lg">Choisissez votre espace pour vous connecter ou créer votre compte. Chaque espace est réservé à son public.</p>
        </div>
      </section>
      <section className="pb-20">
        <div className="mx-auto grid max-w-5xl grid-cols-1 gap-4 px-5 md:grid-cols-3">
          {CARDS.map((c) => (
            <Link key={c.href} href={c.href} className="group flex min-w-0 flex-col rounded-3xl bg-[#0E1A38] p-6 ring-1 ring-white/10 transition hover:-translate-y-1 hover:ring-crimson">
              <span className={"grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br ring-4 ring-white/10 " + c.g}><c.icon size={24} aria-hidden /></span>
              <span className="mt-4 text-xl font-bold">{c.title}</span>
              <span className="mt-1 text-sm text-white/65">{c.text}</span>
              <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold">Se connecter ou créer un compte <ArrowRight size={16} aria-hidden className="transition group-hover:translate-x-1" /></span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
