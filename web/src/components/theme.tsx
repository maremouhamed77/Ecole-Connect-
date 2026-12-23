"use client";
import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { THEME_COLOR, THEME_COOKIE, themeOf, type Theme } from "@/lib/theme";

const EVENT = "ec-theme";
function apply(theme: Theme) {
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[theme]);
  window.dispatchEvent(new Event(EVENT));
}
const subscribe = (cb: () => void) => { window.addEventListener(EVENT, cb); return () => window.removeEventListener(EVENT, cb); };
/** Affichage en cours. `initial` vient du cookie lu par le serveur : pas de saut à l'ouverture. */
const useTheme = (initial: Theme) => useSyncExternalStore(subscribe, () => themeOf(document.documentElement.dataset.theme), () => initial);

/** Interrupteur du menu de profil. */
export function ThemeSwitch({ initial, className = "" }: { initial: Theme; className?: string }) {
  const dark = useTheme(initial) === "dark";
  return (
    <button type="button" role="switch" aria-checked={dark} onClick={() => apply(dark ? "light" : "dark")} className={className}>
      <Moon size={16} aria-hidden />Mode sombre
      <span aria-hidden className={"ml-auto flex h-5 w-9 items-center rounded-full p-0.5 transition duration-200 " + (dark ? "bg-electric" : "bg-slate-400")}>
        <span className={"h-4 w-4 rounded-full bg-white transition duration-200 " + (dark ? "translate-x-4" : "")} />
      </span>
    </button>
  );
}

// Aperçus : couleurs fixes, elles montrent chaque affichage quel que soit celui en cours
const CHOICES = [
  { key: "light", label: "Clair", Icon: Sun, page: "#F2F6FC", menu: "#0B2545", card: "#FFFFFF", text: "#0B2545", soft: "#C9D6E6" },
  { key: "dark", label: "Sombre", Icon: Moon, page: "#070E24", menu: "#05070F", card: "#0E1A38", text: "#E6ECFA", soft: "#31436F" },
] as const;

/** Réglage « Affichage » des paramètres : personnel, gardé sur l'appareil, appliqué tout de suite. */
export function ThemeChoice({ initial }: { initial: Theme }) {
  const theme = useTheme(initial);
  return (
    <fieldset>
      <legend className="font-semibold text-navy">Affichage</legend>
      <p className="mt-1 mb-3 text-sm text-slate-500">Votre choix s&apos;applique tout de suite, seulement pour vous et sur cet appareil.</p>
      <div className="grid grid-cols-2 gap-3">
        {CHOICES.map(({ key, label, Icon, ...c }) => (
          <label key={key} className="cursor-pointer rounded-xl p-2 ring-1 ring-slate-300 transition has-checked:ring-2 has-checked:ring-electric has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-electric">
            <input type="radio" name="theme" value={key} checked={theme === key} onChange={() => apply(key)} className="sr-only" />
            <span aria-hidden className="flex h-20 overflow-hidden rounded-lg ring-1 ring-slate-200" style={{ background: c.page }}>
              <span className="w-1/4" style={{ background: c.menu }} />
              <span className="m-2 flex-1 space-y-1.5 rounded-md p-2" style={{ background: c.card }}>
                <span className="block h-1.5 w-1/2 rounded-full" style={{ background: c.text }} />
                <span className="block h-1.5 w-4/5 rounded-full" style={{ background: c.soft }} />
                <span className="block h-2.5 w-1/3 rounded-full bg-electric" />
              </span>
            </span>
            <span className="flex items-center gap-2 px-1 pt-2 text-sm font-medium"><Icon size={16} aria-hidden className="shrink-0" />{label}{theme === key && <span className="ml-auto text-xs text-electric">Choisi</span>}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
