export type Theme = "light" | "dark";
export const THEME_COOKIE = "ec_theme";
/** Clair pour tous, sauf choix contraire fait sur cet appareil. */
export const themeOf = (v?: string): Theme => (v === "dark" ? "dark" : "light");
/** Couleur de la barre du navigateur sur téléphone : celle de l'en-tête. */
export const THEME_COLOR: Record<Theme, string> = { light: "#FFFFFF", dark: "#05070F" };

const SOFT = ["bg-sky-100 text-navy-600", "bg-[#E3ECFF] text-[#1E4FC2]", "bg-[#FFF3D6] text-[#8A5A00]"];
/** Teintes pâles tirées du logo (bleu ciel, bleu, ambre), à tour de rôle, pour l'affichage clair. */
export const softTint = (n: number) => SOFT[n % SOFT.length];
