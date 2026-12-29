import type { CSSProperties } from "react";

export const DEFAULT_BRAND = { primary: "#2563EB", secondary: "#0B2545" };
/** Le menu porte de petits textes blancs : sa couleur doit être bien foncée. */
export const MENU_CONTRAST = 9;
export const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

function lum(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Contraste WCAG entre deux couleurs hexadécimales. */
export function contrast(a: string, b: string) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Rapproche une couleur du noir (ou du blanc, sur un fond sombre) jusqu'à ce qu'elle soit lisible sur `on`. */
export function readable(hex: string, min: number, on = "#FFFFFF") {
  const end = lum(on) > 0.5 ? 0 : 255;
  let v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), out = hex;
  while (contrast(out, on) < min) {
    v = v.map((c) => c + (end - c) * 0.05);
    out = "#" + v.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");
  }
  return out;
}

/**
 * Variables CSS qui remplacent la palette ÉcoleConnect par celle de l'établissement
 * (boutons, liens, menu latéral, titres). Rien n'est changé si ce sont les couleurs par défaut.
 */
export function brandStyle(primary?: string | null, secondary?: string | null): CSSProperties | undefined {
  const p = primary && HEX_RE.test(primary) ? primary : DEFAULT_BRAND.primary;
  const sec = secondary && HEX_RE.test(secondary) ? secondary : DEFAULT_BRAND.secondary;
  if (p.toUpperCase() === DEFAULT_BRAND.primary && sec.toUpperCase() === DEFAULT_BRAND.secondary.toUpperCase()) return undefined;
  const s = readable(sec, MENU_CONTRAST), action = readable(p, 5);
  return {
    "--color-electric": action,
    "--brand-action": action, // boutons, dans les deux affichages
    "--brand-primary": readable(p, 4.5, "#1A2B5C"), // liens de l'affichage sombre
    "--color-navy": s,
    "--color-night": `color-mix(in oklab, ${s}, black 45%)`,
    "--color-navy-700": `color-mix(in oklab, ${s}, white 12%)`,
    "--color-navy-600": `color-mix(in oklab, ${s}, ${p} 45%)`,
    "--color-sky": `color-mix(in oklab, ${p}, white 45%)`,
    "--color-sky-100": `color-mix(in oklab, ${p}, white 88%)`,
    "--color-sky-50": `color-mix(in oklab, ${p}, white 94%)`,
  } as CSSProperties;
}
