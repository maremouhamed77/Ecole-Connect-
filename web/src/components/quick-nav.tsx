"use client";
import { ArrowUp } from "lucide-react";
import Link from "next/link";
import { softTint } from "@/lib/theme";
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
      className={"fixed right-4 z-40 flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-electric text-white shadow-lg shadow-electric/25 ring-4 ring-white/80 dark:bg-[#E11D2E] dark:shadow-[#E11D2E]/30 transition duration-300 hover:brightness-110 " +
        (show ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0") + " " + className}>
      <ArrowUp size={22} aria-hidden />
    </button>
  );
}

type Shortcut = { href: string; label: string; icon: React.ReactNode; badge?: number };
type Theme = { from: string; to: string; label: string };

function Badge({ n }: { n?: number }) {
  if (!n) return null;
  return <span aria-label={`${n} nouveau(x)`} className="absolute -top-1 -right-1 min-w-5 rounded-full bg-[#E11D2E] px-1.5 text-center text-[11px] leading-5 font-bold text-white ring-2 ring-panel">{n > 99 ? "99+" : n}</span>;
}

// Affichage sombre : dégradés des cercles de raccourcis (un par entrée, dans l'ordre). En clair : teintes pâles du logo.
const RINGS = [
  "dark:from-[#2563EB] dark:to-[#7C5CFF]", "dark:from-[#E11D2E] dark:to-[#F97316]", "dark:from-[#19C3B1] dark:to-[#2563EB]", "dark:from-[#F59E0B] dark:to-[#E11D2E]",
  "dark:from-[#7C5CFF] dark:to-[#EC4899]", "dark:from-[#10B981] dark:to-[#19C3B1]", "dark:from-[#5FB0F5] dark:to-[#2563EB]", "dark:from-[#EC4899] dark:to-[#E11D2E]",
];

/** Fonctionnalités ouvertes, de la plus récente à la moins récente, mémorisées dans un cookie propre au compte. */
type Recent = { cookie: string; hrefs: string[] };
const RECENT_MAX = 5;

/** Place en tête la fonctionnalité de la page ouverte (une sous-page compte pour sa rubrique). */
function remember(hrefs: string[], path: string, items: Shortcut[]) {
  const open = items.find((i) => path === i.href || path.startsWith(i.href + "/"));
  return open ? [open.href, ...hrefs.filter((h) => h !== open.href)].slice(0, RECENT_MAX) : hrefs;
}

/**
 * Raccourcis en cercles colorés (style « stories »), sur l'accueil de l'espace.
 * Avec `recent` : seulement les 5 dernières fonctionnalités utilisées, complétées au début par l'ordre de `items`.
 * Sinon : 6 au plus, le reste sous « Plus ».
 */
export function HomeShortcuts({ home, items, theme, recent }: { home: string; items: Shortcut[]; theme?: Theme; recent?: Recent }) {
  const path = usePathname();
  const [all, setAll] = useState(false);
  // Le menu reste monté d'une page à l'autre : l'ordre se met à jour à chaque changement de page.
  const [seen, setSeen] = useState(path);
  const [last, setLast] = useState(() => remember(recent?.hrefs ?? [], path, items));
  if (path !== seen) { setSeen(path); setLast(remember(last, path, items)); }
  const cookie = recent?.cookie;
  useEffect(() => {
    if (cookie && last.length) document.cookie = `${cookie}=${encodeURIComponent(last.join(","))}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
  }, [cookie, last]);
  if (path !== home) return null;
  const many = !recent && items.length > 6;
  const used = last.flatMap((h) => items.find((i) => i.href === h) ?? []);
  const shown = recent ? [...used, ...items.filter((i) => !used.includes(i))].slice(0, RECENT_MAX) : many && !all ? items.slice(0, 5) : items;
  const circle = (n: number, content: React.ReactNode, badge?: number) => (
    <span className={"relative rounded-full bg-sky/50 p-[2px] dark:bg-gradient-to-tr dark:p-[3px] transition duration-300 group-hover:scale-105 group-hover:rotate-3 " + RINGS[n % RINGS.length]}>
      <span className="block rounded-full bg-panel p-[3px] dark:bg-[#070E24]">
        <span className={"flex h-14 w-14 items-center justify-center rounded-full sm:h-16 sm:w-16 dark:bg-gradient-to-br dark:text-white dark:shadow-lg " + softTint(n) + " " + RINGS[n % RINGS.length]}>{content}</span>
      </span>
      <Badge n={badge} />
    </span>
  );
  return (
    <nav aria-label="Raccourcis" className="relative mb-7 overflow-hidden rounded-3xl bg-panel p-4 ring-1 ring-line sm:p-5 dark:bg-gradient-to-br dark:from-[#0B1638] dark:via-[#0A1230] dark:to-[#16091A]">
      <div aria-hidden className="pointer-events-none absolute hidden dark:block -top-16 -right-10 h-48 w-48 rounded-full blur-3xl" style={{ background: (theme?.to ?? "#E11D2E") + "40" }} />
      <div aria-hidden className="pointer-events-none absolute hidden dark:block -bottom-20 left-10 h-48 w-48 rounded-full blur-3xl" style={{ background: (theme?.from ?? "#2563EB") + "4D" }} />
      <p className="relative flex items-center gap-2 text-[11px] font-bold tracking-[0.2em] text-fg-soft uppercase">
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: theme?.from ?? "#E11D2E" }} />{theme ? theme.label : "Accès rapide"}
      </p>
      <div className="relative mt-3 grid grid-cols-3 gap-x-2 gap-y-4 sm:flex sm:flex-wrap sm:gap-5">
        {shown.map((i, n) => (
          <Link key={i.href} href={i.href} className="group flex flex-col items-center gap-2 text-center sm:w-[88px]">
            {circle(n, i.icon, i.badge)}
            <span className="text-[11.5px] leading-tight font-medium text-fg">{i.label}</span>
          </Link>
        ))}
        {many && (
          <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="group flex cursor-pointer flex-col items-center gap-2 text-center sm:w-[88px]">
            <span className="relative rounded-full bg-line p-[3px] transition duration-300 group-hover:scale-105">
              <span className="block rounded-full bg-panel p-[3px] dark:bg-[#070E24]">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-panel-hover text-2xl font-bold text-fg sm:h-16 sm:w-16">{all ? "−" : "+"}</span>
              </span>
              {!all && <Badge n={items.slice(5).reduce((a, i) => a + (i.badge ?? 0), 0)} />}
            </span>
            <span className="text-[11.5px] leading-tight font-medium text-fg">{all ? "Moins" : "Plus"}</span>
          </button>
        )}
      </div>
    </nav>
  );
}

/** Barre d'onglets fixe en bas de l'écran sur téléphone. */
export function MobileTabBar({ items, accent = "#E11D2E" }: { items: Shortcut[]; accent?: string }) {
  const path = usePathname();
  return (
    <nav aria-label="Navigation rapide" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden">
      <div className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((i) => {
          const on = path === i.href || (i.href.split("/").length > 2 && path.startsWith(i.href));
          return (
            <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined}
              className={"relative flex flex-col items-center gap-0.5 px-1 py-2 text-[11px] font-medium transition " + (on ? "text-fg" : "text-fg-soft")}>
              {on && <span aria-hidden className="absolute top-0 h-0.5 w-8 rounded-full" style={{ background: accent }} />}
              <span className={"relative flex h-8 w-8 items-center justify-center rounded-full transition " + (on ? "text-white shadow-lg" : "")} style={on ? { background: accent } : undefined}>{i.icon}<Badge n={i.badge} /></span>
              <span className="max-w-full truncate">{i.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
