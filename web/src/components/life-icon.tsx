import {
  BookOpen, Briefcase, CalendarDays, Dumbbell, FlaskConical, Globe2, HandHeart, HeartPulse, Leaf, Megaphone, Mic, Music, Palette, Plane, Star, Trophy,
  UsersRound, UserCheck, type LucideIcon,
} from "lucide-react";
import { softTint } from "@/lib/theme";

/** Icônes proposées pour les rubriques de « Vie de l'école ». */
export const LIFE_ICONS: Record<string, [string, LucideIcon]> = {
  etoile: ["Étoile", Star], calendrier: ["Calendrier", CalendarDays], delegues: ["Délégués", UserCheck], clubs: ["Groupe", UsersRound], sport: ["Sport", Dumbbell],
  musique: ["Musique", Music], arts: ["Arts", Palette], lecture: ["Lecture", BookOpen], science: ["Sciences", FlaskConical], parole: ["Prise de parole", Mic],
  voyage: ["Voyage", Plane], monde: ["Monde", Globe2], parrainage: ["Entraide", HandHeart], sante: ["Santé", HeartPulse], nature: ["Nature", Leaf],
  metiers: ["Métiers", Briefcase], concours: ["Trophée", Trophy], affichage: ["Annonces", Megaphone],
};
export function LifeIcon({ name, size = 24 }: { name: string; size?: number }) {
  const I = (LIFE_ICONS[name] ?? LIFE_ICONS.etoile)[1];
  return <I size={size} strokeWidth={1.9} aria-hidden />;
}
const GRADIENTS = [
  "dark:from-[#E11D2E] dark:to-[#F97316]", "dark:from-[#2563EB] dark:to-[#7C5CFF]", "dark:from-[#19C3B1] dark:to-[#2563EB]", "dark:from-[#F59E0B] dark:to-[#E11D2E]", "dark:from-[#EC4899] dark:to-[#7C5CFF]",
  "dark:from-[#059669] dark:to-[#19C3B1]", "dark:from-[#5FB0F5] dark:to-[#2563EB]", "dark:from-[#B45309] dark:to-[#F59E0B]", "dark:from-[#7C5CFF] dark:to-[#EC4899]",
];
/** Clair : teintes pâles du logo (bleu ciel, bleu, ambre). Sombre : dégradés vifs. */
export const lifeGradient = (n: number) => `${softTint(n)} dark:bg-gradient-to-br dark:text-white ${GRADIENTS[n % GRADIENTS.length]}`;
