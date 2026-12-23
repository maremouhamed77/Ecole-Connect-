"use client";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { NavBadge, revealInMenu } from "./nav-menu";

type Item = { href: string; label: string; icon: React.ReactNode };

/** Entrée du menu qui déroule une liste de pages ; ouverte d'office quand on est dans l'une d'elles. */
export function NavDropdown({ href, label, icon, badge, all, links }: { href: string; label: string; icon: React.ReactNode; badge?: number; all: string; links: Item[] }) {
  const path = usePathname();
  const inside = path === href || path.startsWith(href + "/");
  const [choice, setChoice] = useState<boolean | null>(null);
  const open = choice ?? inside;
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) revealInMenu(box.current);
  }, [open]);
  const row = (on: boolean) => "flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs lg:py-1.5 transition duration-200 hover:bg-white/10 hover:text-white " + (on ? "bg-white/10 font-semibold text-white" : "text-white/75");
  return (
    <div ref={box}>
      <button type="button" onClick={() => setChoice(!open)} aria-expanded={open} aria-controls={id}
        className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[13px] lg:py-1.5 text-white/90 origin-left transition duration-200 hover:scale-105 hover:bg-white/10 motion-reduce:transform-none">
        <span className="flex items-center gap-2.5"><span className="shrink-0 text-(--c,currentColor)">{icon}</span>{label}</span>
        <span className="flex items-center gap-2">
          <NavBadge n={badge} />
          <ChevronDown size={14} aria-hidden className={"transition duration-200 " + (open ? "rotate-180" : "")} />
        </span>
      </button>
      <ul id={id} hidden={!open} className="mt-1 mb-2 ml-5 space-y-0.5 border-l border-white/15 pl-2">
        <li><Link href={href} aria-current={path === href ? "page" : undefined} className={row(path === href)}>{all}</Link></li>
        {links.map((l) => <li key={l.href}><Link href={l.href} aria-current={path === l.href ? "page" : undefined} className={row(path === l.href)}><span className="shrink-0">{l.icon}</span>{l.label}</Link></li>)}
      </ul>
    </div>
  );
}
