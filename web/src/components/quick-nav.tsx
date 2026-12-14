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
      className={"fixed right-4 z-40 flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-electric text-white shadow-lg shadow-electric/30 ring-4 ring-white transition duration-300 hover:brightness-110 " +
        (show ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0") + " " + className}>
      <ArrowUp size={22} aria-hidden />
    </button>
  );
}

type Shortcut = { href: string; label: string; icon: React.ReactNode };

/** Raccourcis en tuiles, affichés seulement sur l'accueil de l'espace. */
export function HomeShortcuts({ home, items }: { home: string; items: Shortcut[] }) {
  const path = usePathname();
  if (path !== home) return null;
  return (
    <nav aria-label="Raccourcis" className="mb-6">
      <p className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">Accès rapide</p>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-4 sm:px-0 lg:grid-cols-6 xl:grid-cols-8 [&::-webkit-scrollbar]:hidden">
        {items.map((i) => (
          <Link key={i.href} href={i.href} className="group flex w-24 shrink-0 flex-col items-center gap-1.5 rounded-2xl bg-white p-3 sm:w-auto text-center text-xs font-medium text-navy ring-1 ring-slate-200 transition duration-200 hover:-translate-y-0.5 hover:shadow-md hover:ring-electric/40">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-electric/10 text-electric transition group-hover:bg-electric group-hover:text-white">{i.icon}</span>
            <span className="leading-tight">{i.label}</span>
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
    <nav aria-label="Navigation rapide" className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden">
      <div className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((i) => {
          const on = path === i.href || (i.href.split("/").length > 2 && path.startsWith(i.href));
          return (
            <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined}
              className={"flex flex-col items-center gap-0.5 px-1 py-2 text-[11px] font-medium transition " + (on ? "text-electric" : "text-slate-500")}>
              {i.icon}<span className="max-w-full truncate">{i.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
