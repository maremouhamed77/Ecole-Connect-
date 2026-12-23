import Link from "next/link";
import { HeroCarousel } from "@/components/hero-carousel";
import { Logo } from "@/components/ui";
import { PHOTOS } from "@/lib/photos";

// Aucune légende : ces photos ne disent rien de ce que contient l'application.
const SLIDES = [PHOTOS.etudiant, PHOTOS.classe, PHOTOS.lecture, PHOTOS.eleves, PHOTOS.ecole].map((src) => ({ src, alt: "" }));

/**
 * Seules pages visibles sans connexion : les photos à gauche (en haut sur téléphone), le formulaire à droite.
 */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-dark flex min-h-dvh flex-col lg:grid lg:grid-cols-[1.15fr_1fr]" style={{ background: "#070E24" }}>
      <section className="relative h-[30dvh] max-h-72 shrink-0 overflow-hidden bg-gradient-to-br from-ink via-[#0B1530] to-[#13214A] lg:sticky lg:top-0 lg:h-dvh lg:max-h-none">
        <HeroCarousel slides={SLIDES} />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-[#070E24] to-transparent lg:inset-y-0 lg:right-0 lg:left-auto lg:h-auto lg:w-40 lg:bg-gradient-to-l" />
      </section>
      <section className="relative flex flex-1 flex-col items-center px-6 pt-2 pb-8 lg:justify-center lg:py-12">
        <div className="w-full max-w-sm">
          <Link href="/" aria-label="ÉcoleConnect, accueil" className="mb-6 flex w-fit lg:mb-10"><Logo size={40} light /></Link>
          {children}
        </div>
      </section>
    </div>
  );
}
