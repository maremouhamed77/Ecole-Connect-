"use client";
import { Suspense, useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

// Pages visitées depuis l'ouverture (chemin + filtres). document.referrer ne suit pas la navigation
// interne : sans cette liste, « Retour » se trompait de page dans l'application installée.
let trail: { path: string; url: string }[] = [];
export function clearTrail() { trail = []; }

type Props = { home: string; label?: string; className?: string; labelClassName?: string };

function Back({ home, label = "Retour", className = "", labelClassName }: Props) {
  const router = useRouter();
  const path = usePathname();
  const query = useSearchParams().toString();
  useEffect(() => {
    const here = { path, url: query ? `${path}?${query}` : path };
    if (path === home) trail = [here];
    else if (trail.at(-1)?.path === path) trail[trail.length - 1] = here; // simple changement de filtre
    else if (trail.at(-2)?.path === path) { trail.pop(); trail[trail.length - 1] = here; }
    else trail.push(here);
  }, [path, query, home]);
  if (path === home) return null;
  const back = () => {
    // Dans un espace, on ne sort jamais de cet espace ; un formulaire « nouveau » déjà envoyé est sauté.
    const ok = (p: string) => !p.endsWith("/nouveau") && (home === "/presentation" || p === home || p.startsWith(home + "/") || p === "/profil");
    while (trail.length > 1 && !ok(trail[trail.length - 2].path)) trail.splice(-2, 1);
    if (trail.length > 1) return router.push(trail[trail.length - 2].url);
    const parent = path.split("/").slice(0, -1).join("/");
    router.push(parent.startsWith(home) ? parent : home);
  };
  return (
    <button type="button" onClick={back} aria-label={label}
      className={"inline-flex cursor-pointer items-center gap-1.5 rounded-full text-sm font-semibold transition duration-200 focus-visible:outline-2 focus-visible:outline-electric " + className}>
      <ArrowLeft size={18} aria-hidden /> <span className={labelClassName}>{label}</span>
    </button>
  );
}

/** Bouton « Retour » : dernière page visitée (avec ses filtres), sinon la page au-dessus, sinon l'accueil. */
export function BackButton(props: Props) {
  return <Suspense fallback={null}><Back {...props} /></Suspense>;
}
