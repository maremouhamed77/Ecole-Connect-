"use client";
import { ArrowUp } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** Barre de raccourcis collante vers les sections de la page, avec la section en cours surlignée. */
export function SectionNav({ links, dark = false }: { links: { id: string; label: string }[]; dark?: boolean }) {
  const [active, setActive] = useState(links[0]?.id);
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const els = links.map((l) => document.getElementById(l.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setActive(vis[0].target.id);
    }, { rootMargin: "-130px 0px -55% 0px" });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [links]);
  useEffect(() => {
    // Garde le raccourci actif visible dans la barre (mobile : défilement horizontal).
    const b = bar.current; const a = b?.querySelector<HTMLElement>(`[data-id="${active}"]`);
    if (b && a) b.scrollTo({ left: a.offsetLeft - b.clientWidth / 2 + a.clientWidth / 2, behavior: "smooth" });
  }, [active]);
  return (
    <nav aria-label="Aller à une section" className={"sticky top-[58px] z-30 border-b backdrop-blur-lg " + (dark ? "border-white/10 bg-night/85" : "border-slate-200 bg-white/90")}>
      <div ref={bar} className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-5 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {links.map((l) => (
          <a key={l.id} href={`#${l.id}`} data-id={l.id} aria-current={active === l.id ? "true" : undefined}
            className={"shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition duration-200 " +
              (active === l.id ? "bg-electric text-white shadow-sm shadow-electric/30" : dark ? "text-white/75 ring-1 ring-white/15 hover:bg-white/10" : "text-slate-600 ring-1 ring-slate-200 hover:bg-sky-50 hover:text-navy")}>
            {l.label}
          </a>
        ))}
      </div>
    </nav>
  );
}

/** Bouton flottant « Haut de page », visible après un peu de défilement. */
export function ScrollTop({ className = "" }: { className?: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > 500);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <button type="button" aria-label="Revenir en haut de la page" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className={"fixed right-4 z-40 flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-[#E11D2E] text-white shadow-lg shadow-[#E11D2E]/30 ring-4 ring-white/80 transition duration-300 hover:brightness-110 " +
        (show ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0") + " " + className}>
      <ArrowUp size={22} aria-hidden />
    </button>
  );
}

type Shortcut = { href: string; label: string; icon: React.ReactNode };

// Dégradés des cercles de raccourcis (un par entrée, dans l'ordre).
const RINGS = [
  "from-[#2563EB] to-[#7C5CFF]", "from-[#E11D2E] to-[#F97316]", "from-[#19C3B1] to-[#2563EB]", "from-[#F59E0B] to-[#E11D2E]",
  "from-[#7C5CFF] to-[#EC4899]", "from-[#10B981] to-[#19C3B1]", "from-[#5FB0F5] to-[#2563EB]", "from-[#EC4899] to-[#E11D2E]",
];

/** Raccourcis en cercles colorés (style « stories »), affichés seulement sur l'accueil de l'espace. */
export function HomeShortcuts({ home, items }: { home: string; items: Shortcut[] }) {
  const path = usePathname();
  if (path !== home) return null;
  return (
    <nav aria-label="Raccourcis" className="relative mb-7 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B1638] via-[#0A1230] to-[#16091A] p-4 ring-1 ring-white/10 sm:p-5">
      <div aria-hidden className="pointer-events-none absolute -top-16 -right-10 h-48 w-48 rounded-full bg-[#E11D2E]/25 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-20 left-10 h-48 w-48 rounded-full bg-[#2563EB]/30 blur-3xl" />
      <p className="relative flex items-center gap-2 text-[11px] font-bold tracking-[0.2em] text-white/70 uppercase"><span className="h-1.5 w-1.5 rounded-full bg-[#E11D2E]" />Accès rapide</p>
      <div className="relative -mx-4 mt-3 flex gap-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:gap-5 sm:px-0 [&::-webkit-scrollbar]:hidden">
        {items.map((i, n) => (
          <Link key={i.href} href={i.href} className="group flex w-[76px] shrink-0 flex-col items-center gap-2 text-center sm:w-[88px]">
            <span className={"rounded-full bg-gradient-to-tr p-[3px] transition duration-300 group-hover:scale-105 group-hover:rotate-3 " + RINGS[n % RINGS.length]}>
              <span className="block rounded-full bg-[#070E24] p-[3px]">
                <span className={"flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br text-white shadow-lg sm:h-16 sm:w-16 " + RINGS[n % RINGS.length]}>{i.icon}</span>
              </span>
            </span>
            <span className="text-[11.5px] leading-tight font-medium text-white/85 group-hover:text-white">{i.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** Barre d'onglets fixe en bas de l'écran sur téléphone. */
export function MobileTabBar({ items }: { items: Shortcut[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Navigation rapide" className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#05070F]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden">
      <div className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((i) => {
          const on = path === i.href || (i.href.split("/").length > 2 && path.startsWith(i.href));
          return (
            <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined}
              className={"relative flex flex-col items-center gap-0.5 px-1 py-2 text-[11px] font-medium transition " + (on ? "text-white" : "text-white/55")}>
              {on && <span aria-hidden className="absolute top-0 h-0.5 w-8 rounded-full bg-[#E11D2E]" />}
              <span className={"flex h-8 w-8 items-center justify-center rounded-full transition " + (on ? "bg-[#E11D2E] text-white shadow-lg shadow-[#E11D2E]/40" : "")}>{i.icon}</span>
              <span className="max-w-full truncate">{i.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
