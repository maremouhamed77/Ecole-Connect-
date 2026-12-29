import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SERVICES } from "@/components/profile-tiles";
import { InstallButton } from "@/components/install-app";

export const metadata = { title: "Services", description: "Inscription, import Excel, tarifs, sécurité, aide : tout ce qui ne dépend pas d'un espace." };

export default function Services() {
  return (
    <div className="bg-ink text-white">
      <section className="mx-auto max-w-5xl px-5 pt-12 pb-6 sm:pt-16">
        <p className="text-xs font-bold tracking-[.25em] text-crimson uppercase">Services</p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-5xl">Tout le reste, au même endroit</h1>
        <p className="mt-3 max-w-2xl text-white/70">Ce qui ne dépend pas d&apos;un espace parent/tuteur, élève, enseignant ou administration.</p>
        <div className="mt-6 rounded-2xl bg-gradient-to-br from-[#16244F] to-[#3B0A14] p-5 ring-1 ring-white/10">
          <p className="font-bold">ÉcoleConnect sur votre téléphone</p>
          <p className="mt-1 text-sm text-white/70">Ajoutez l&apos;icône à votre écran d&apos;accueil : l&apos;application s&apos;ouvre en plein écran, comme les autres.</p>
          <InstallButton className="mt-4" />
          <p className="mt-3 text-xs text-white/50">Si le bouton n&apos;apparaît pas : ouvrez le menu du navigateur puis « Ajouter à l&apos;écran d&apos;accueil » ou « Installer l&apos;application ».</p>
        </div>
      </section>
      <section className="mx-auto grid max-w-5xl grid-cols-1 gap-3 px-5 pb-20 sm:grid-cols-2">
        {SERVICES.map(([h, l, d, Icon]) => (
          <Link key={h} href={h} className="group flex items-center gap-4 rounded-2xl bg-[#0E1A38] p-5 ring-1 ring-white/10 transition hover:ring-crimson">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-crimson"><Icon size={22} aria-hidden /></span>
            <span className="min-w-0 flex-1"><span className="block font-bold">{l}</span><span className="block text-sm text-white/65">{d}</span></span>
            <ArrowRight size={18} aria-hidden className="shrink-0 text-white/40 transition group-hover:translate-x-1 group-hover:text-white" />
          </Link>
        ))}
      </section>
    </div>
  );
}
