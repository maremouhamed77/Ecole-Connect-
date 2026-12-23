import {
  BookOpen, Briefcase, CalendarDays, Dumbbell, FlaskConical, Globe2, HandHeart, HeartPulse, Leaf, Megaphone, Mic, Music, Palette, Plane, Star, Trophy,
  UsersRound, UserCheck, type LucideIcon,
} from "lucide-react";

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
  "from-[#E11D2E] to-[#F97316]", "from-[#2563EB] to-[#7C5CFF]", "from-[#19C3B1] to-[#2563EB]", "from-[#F59E0B] to-[#E11D2E]", "from-[#EC4899] to-[#7C5CFF]",
  "from-[#059669] to-[#19C3B1]", "from-[#5FB0F5] to-[#2563EB]", "from-[#B45309] to-[#F59E0B]", "from-[#7C5CFF] to-[#EC4899]",
];
export const lifeGradient = (n: number) => GRADIENTS[n % GRADIENTS.length];
