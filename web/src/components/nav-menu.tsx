"use client";
import { ChevronDown, ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

const within = (path: string, href: string) => path === href || path.startsWith(href + "/");

/** Menu plus haut que l'écran : la liste qu'on vient d'ouvrir est amenée en vue, sans bouger la page. */
export function revealInMenu(el: HTMLElement | null) {
  const menu = el?.closest<HTMLElement>("[data-menu]");
  if (!el || !menu) return;
  const r = el.getBoundingClientRect(), m = menu.getBoundingClientRect();
  if (r.bottom > m.bottom) menu.scrollTop += Math.min(r.bottom - m.bottom, r.top - m.top);
}

export function NavBadge({ n }: { n?: number }) {
  if (!n) return null;
  return <span className="min-w-5 rounded-full bg-[#E11D2E] px-1.5 text-center text-[11px] font-bold text-white">{n > 99 ? "99+" : n}</span>;
}

/** Entrée simple du menu, surlignée quand on est dans sa page. `exact` : l'accueil de l'espace, dont l'adresse commence toutes les autres. */
export function NavLink({ href, label, icon, badge, exact }: { href: string; label: string; icon: React.ReactNode; badge?: number; exact?: boolean }) {
  const path = usePathname();
  const on = exact ? path === href : within(path, href);
  return (
    <Link href={href} aria-current={path === href ? "page" : undefined}
      className={"flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-[13px] lg:py-1.5 origin-left transition duration-200 hover:scale-105 hover:bg-sky-100 motion-reduce:transform-none dark:hover:bg-white/10 " + (on ? "bg-(--c,var(--color-electric))/15 font-semibold text-navy dark:bg-(--c,#ffffff)/20 dark:text-white" : "text-navy dark:text-white/90")}>
      <span className="flex items-center gap-2.5"><span className="shrink-0 text-[color-mix(in_oklab,var(--c,currentColor),black_30%)] dark:text-(--c,currentColor)">{icon}</span>{label}</span>
      <NavBadge n={badge} />
    </Link>
  );
}

export type NavSection = { key: string; title: string; color: string; badge?: number; links: { href: string; label: string }[]; content: React.ReactNode };

/**
 * Sections repliables du menu. Le choix est gardé dans un cookie propre au compte, lu par le serveur : pas de saut à l'affichage.
 * Une section réduite montre encore ce qui compte : ses pastilles, et la page ouverte si elle s'y trouve.
 */
export function NavSections({ top, sections, initialOpen, cookie }: { top: React.ReactNode; sections: NavSection[]; initialOpen: string[]; cookie: string }) {
  const [open, setOpen] = useState(initialOpen);
  const save = (keys: string[]) => {
    setOpen(keys);
    // « - » : tout est réduit (à distinguer d'une première visite)
    document.cookie = `${cookie}=${encodeURIComponent(keys.join(",") || "-")}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
  };
  const any = sections.some((s) => open.includes(s.key));
  const AllIcon = any ? ChevronsDownUp : ChevronsUpDown;
  return (
    <nav aria-label="Menu" className="space-y-1">
      {sections.length > 1 && (
        <button type="button" onClick={() => save(any ? [] : sections.map((s) => s.key))}
          className="z-10 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-panel px-3 py-2 text-[11px] font-semibold text-fg-soft ring-1 ring-line transition duration-200 ring-inset hover:bg-sky-50 hover:text-fg dark:text-white/80 dark:ring-white/15 dark:hover:text-white dark:bg-[#0B1020] dark:hover:bg-[#1B2136] lg:sticky lg:top-0 lg:py-1.5">
          {/* pointer-events-none : l'icône change au clic, le menu du téléphone croirait à un clic en dehors */}
          <AllIcon size={13} aria-hidden className="pointer-events-none" />{any ? "Tout réduire" : "Tout dérouler"}
        </button>
      )}
      {top}
      {sections.map((s) => (
        <Section key={s.key} section={s} open={open.includes(s.key)} toggle={() => save(open.includes(s.key) ? open.filter((k) => k !== s.key) : [...open, s.key])} />
      ))}
    </nav>
  );
}

function Section({ section: s, open, toggle }: { section: NavSection; open: boolean; toggle: () => void }) {
  const path = usePathname();
  const here = s.links.find((l) => within(path, l.href));
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (open) revealInMenu(box.current);
  }, [open]);
  return (
    <div ref={box} style={{ ["--c" as string]: s.color }}>
      <button type="button" onClick={toggle} aria-expanded={open} aria-controls={id}
        className={"flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border-l-[3px] border-(--c) py-2 pr-2.5 pl-2.5 text-left text-navy dark:text-white origin-left transition duration-200 hover:scale-105 hover:bg-(--c)/25 dark:hover:bg-(--c)/45 focus-visible:scale-105 motion-reduce:transform-none lg:py-1.5 " + (open || here ? "bg-(--c)/18 dark:bg-(--c)/35" : "bg-(--c)/10 dark:bg-(--c)/18")}>
        <span className="min-w-0">
          <span className="block text-[11px] leading-5 font-bold tracking-wide uppercase">{s.title}</span>
          {!open && here && <span className="block truncate text-[11px] opacity-90">{here.label}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {!open && <NavBadge n={s.badge} />}
          <ChevronDown size={15} aria-hidden className={"transition duration-200 " + (open ? "rotate-180" : "")} />
        </span>
      </button>
      <div id={id} hidden={!open} className="mt-0.5 mb-1.5 ml-1.5 space-y-px border-l border-(--c)/40 pl-1">{s.content}</div>
    </div>
  );
}
