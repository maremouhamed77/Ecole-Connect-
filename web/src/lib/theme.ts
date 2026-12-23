export type Theme = "light" | "dark";
export const THEME_COOKIE = "ec_theme";
/** Clair pour tous, sauf choix contraire fait sur cet appareil. */
export const themeOf = (v?: string): Theme => (v === "dark" ? "dark" : "light");
/** Couleur de la barre du navigateur sur téléphone : celle de l'en-tête. */
export const THEME_COLOR: Record<Theme, string> = { light: "#0B2545", dark: "#05070F" };
