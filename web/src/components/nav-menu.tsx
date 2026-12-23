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
      className={"flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm transition duration-200 hover:bg-white/10 " + (on ? "bg-white/10 font-semibold text-white" : "text-white/90")}>
      <span className="flex items-center gap-2.5">{icon}{label}</span>
      <NavBadge n={badge} />
    </Link>
  );
}

export type NavSection = { key: string; title: string; badge?: number; links: { href: string; label: string }[]; content: React.ReactNode };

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
    <nav aria-label="Menu" className="space-y-1.5">
      {sections.length > 1 && (
        <button type="button" onClick={() => save(any ? [] : sections.map((s) => s.key))}
          className="z-10 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0B1020] px-3 py-2 text-xs font-semibold text-white/80 ring-1 ring-white/15 transition duration-200 ring-inset hover:bg-[#1B2136] hover:text-white lg:sticky lg:top-0">
          {/* pointer-events-none : l'icône change au clic, le menu du téléphone croirait à un clic en dehors */}
          <AllIcon size={15} aria-hidden className="pointer-events-none" />{any ? "Tout réduire" : "Tout dérouler"}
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
    <div ref={box}>
      <button type="button" onClick={toggle} aria-expanded={open} aria-controls={id}
        className={"flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border-l-[3px] border-(--space-from) py-2.5 pr-3 pl-2.5 text-left text-white transition duration-200 hover:bg-white/20 " + (open || here ? "bg-white/15" : "bg-white/10")}>
        <span className="min-w-0">
          <span className="block text-[13px] font-bold tracking-wide uppercase">{s.title}</span>
          {!open && here && <span className="block truncate text-xs text-white/75">{here.label}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {!open && <NavBadge n={s.badge} />}
          <ChevronDown size={17} aria-hidden className={"transition duration-200 " + (open ? "rotate-180" : "")} />
        </span>
      </button>
      <div id={id} hidden={!open} className="mt-1 mb-2 space-y-0.5">{s.content}</div>
    </div>
  );
}
