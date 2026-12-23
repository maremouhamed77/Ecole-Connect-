import Link from "next/link";
import { HeroCarousel } from "@/components/hero-carousel";
import { Logo } from "@/components/ui";
import { PHOTOS } from "@/lib/photos";

// Aucune légende : ces photos ne disent rien de ce que contient l'application.
const SLIDES = [PHOTOS.etudiant, PHOTOS.classe, PHOTOS.lecture, PHOTOS.eleves, PHOTOS.ecole].map((src) => ({ src, alt: "" }));

/** Seules pages visibles sans connexion : les photos à gauche, le formulaire à droite. */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-white lg:grid lg:grid-cols-[1.15fr_1fr]">
      <section className="relative h-44 shrink-0 overflow-hidden bg-gradient-to-br from-ink via-night to-navy sm:h-60 lg:h-auto">
        <HeroCarousel slides={SLIDES} />
      </section>
      <section className="relative flex flex-1 flex-col items-center px-6 py-8 lg:justify-center lg:py-12">
        <div className="w-full max-w-sm">
          <Link href="/" aria-label="ÉcoleConnect, page de connexion" className="mb-8 inline-block lg:mb-10"><Logo size={44} /></Link>
          {children}
        </div>
      </section>
    </div>
  );
}
