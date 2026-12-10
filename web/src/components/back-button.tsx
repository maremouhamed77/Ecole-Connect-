"use client";
import { ArrowLeft } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";

/** Bouton « Retour » : page précédente si elle est sur le site, sinon l'accueil de l'espace. */
export function BackButton({ home, label = "Retour", className = "" }: { home: string; label?: string; className?: string }) {
  const router = useRouter();
  const path = usePathname();
  if (path === home) return null;
  const parent = path.split("/").slice(0, -1).join("/") || home;
  return (
    <button type="button" onClick={() => {
      const sameSite = typeof document !== "undefined" && document.referrer.startsWith(window.location.origin);
      if (sameSite && window.history.length > 1) router.back(); else router.push(parent.length >= home.length ? parent : home);
    }}
      className={"inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-sm font-medium text-navy ring-1 ring-slate-200 transition duration-200 hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-electric " + className}>
      <ArrowLeft size={16} aria-hidden /> {label}
    </button>
  );
}
