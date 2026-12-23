"use client";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

type Item = { href: string; label: string; icon: React.ReactNode };

/** Entrée du menu qui déroule une liste de pages ; ouverte d'office quand on est dans l'une d'elles. */
export function NavDropdown({ href, label, icon, badge, all, links }: { href: string; label: string; icon: React.ReactNode; badge?: number; all: string; links: Item[] }) {
  const path = usePathname();
  const inside = path === href || path.startsWith(href + "/");
  const [choice, setChoice] = useState<boolean | null>(null);
  const open = choice ?? inside;
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  // Menu plus haut que l'écran : la liste ouverte est amenée en vue, sans bouger la page
  useEffect(() => {
    const el = box.current, menu = el?.closest<HTMLElement>("[data-menu]");
    if (!open || !el || !menu) return;
    const r = el.getBoundingClientRect(), m = menu.getBoundingClientRect();
    if (r.bottom > m.bottom) menu.scrollTop += Math.min(r.bottom - m.bottom, r.top - m.top);
  }, [open]);
  const row = (on: boolean) => "flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] transition duration-200 hover:bg-white/10 hover:text-white " + (on ? "bg-white/10 font-semibold text-white" : "text-white/75");
  return (
    <div ref={box}>
      <button type="button" onClick={() => setChoice(!open)} aria-expanded={open} aria-controls={id}
        className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm text-white/90 transition duration-200 hover:bg-white/10">
        <span className="flex items-center gap-2.5">{icon}{label}</span>
        <span className="flex items-center gap-2">
          {!!badge && <span className="min-w-5 rounded-full bg-[#E11D2E] px-1.5 text-center text-[11px] font-bold text-white">{badge > 99 ? "99+" : badge}</span>}
          <ChevronDown size={16} aria-hidden className={"transition duration-200 " + (open ? "rotate-180" : "")} />
        </span>
      </button>
      <ul id={id} hidden={!open} className="mt-1 mb-2 ml-5 space-y-0.5 border-l border-white/15 pl-2">
        <li><Link href={href} aria-current={path === href ? "page" : undefined} className={row(path === href)}>{all}</Link></li>
        {links.map((l) => <li key={l.href}><Link href={l.href} aria-current={path === l.href ? "page" : undefined} className={row(path === l.href)}><span className="shrink-0">{l.icon}</span>{l.label}</Link></li>)}
      </ul>
    </div>
  );
}
