"use client";
import { ChevronDown, Repeat, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { LogoutButton } from "./logout-button";

type Props = { name: string; role: string; email?: string; ids: { no: string; label?: string }[]; switchable: boolean; compact?: boolean };

/** Bouton de profil, en haut à droite de chaque page : qui est connecté, son identifiant, changer d'espace, se déconnecter. */
export function ProfileMenu({ name, role, email, ids, switchable, compact }: Props) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(path);
  if (path !== seen) { setSeen(path); setOpen(false); }
  const box = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener("pointerdown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const initials = name.split("@")[0].split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
  const avatar = <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-(--space-from) to-(--space-to) text-xs font-bold text-white">{initials}</span>;
  const row = "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-white/90 transition duration-200 hover:bg-[#1B2A52] hover:text-white";
  return (
    <div ref={box} className="relative">
      <button ref={trigger} type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={id} aria-label={`Mon profil : ${name}`}
        className={"flex cursor-pointer items-center gap-2.5 rounded-full text-left text-white transition duration-200 focus-visible:outline-2 focus-visible:outline-electric " + (compact ? "p-0.5 ring-2 ring-white/25" : "bg-[#0E1A38] py-1 pr-3 pl-1 ring-1 ring-white/15 hover:bg-[#1B2A52]")}>
        {avatar}
        {!compact && <>
          <span className="min-w-0 leading-tight">
            <span className="block max-w-44 truncate text-[13px] font-semibold">{name}</span>
            <span className="block max-w-44 truncate text-[11px] text-white/65 tabular-nums">{ids.length === 1 ? ids[0].no : role}</span>
          </span>
          <ChevronDown size={15} aria-hidden className={"shrink-0 transition duration-200 " + (open ? "rotate-180" : "")} />
        </>}
      </button>
      <div id={id} hidden={!open} className="absolute top-full right-0 z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl bg-[#0E1A38] p-2 text-white shadow-2xl shadow-black/60 ring-1 ring-white/15">
        <div className="border-b border-white/10 px-3 pt-2 pb-3">
          <p className="font-semibold break-words">{name}</p>
          <p className="text-xs text-white/65">{role}</p>
          {email && email !== name && <p className="mt-1 text-xs break-all text-white/65">{email}</p>}
          {ids.map((i) => <p key={i.no} className="mt-2 text-xs text-white/65">Identifiant{ids.length > 1 && i.label ? ` (${i.label})` : ""}<strong className="block text-sm text-white tabular-nums">{i.no}</strong></p>)}
        </div>
        <div className="py-1">
          <Link href="/profil" onClick={() => setOpen(false)} className={row}><UserRound size={16} aria-hidden />Mon profil et mot de passe</Link>
          {switchable && <Link href="/choisir-espace" className={row}><Repeat size={16} aria-hidden />Changer d&apos;espace</Link>}
        </div>
        <LogoutButton className="w-full rounded-xl bg-[#E11D2E] px-3 py-2.5 text-sm font-semibold text-white transition hover:brightness-110" />
      </div>
    </div>
  );
}
