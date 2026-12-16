import Link from "next/link";
import {
  ArrowRight, BookOpenCheck, Building2, CalendarDays, ClipboardCheck, ClipboardList, GraduationCap, HeartHandshake,
  Camera, FileSpreadsheet, ListChecks, LogIn, Megaphone, MessageCircle, Play, ShieldCheck, Tag, Wrench, NotebookPen, ScrollText, School, Users, Video, type LucideIcon,
} from "lucide-react";
import { PROFILES } from "@/lib/profiles";

export const PROFILE_ICON: Record<string, LucideIcon> = { parents: HeartHandshake, eleves: GraduationCap, enseignants: BookOpenCheck, administration: Building2 };
export const FEATURE_ICON: Record<string, LucideIcon> = {
  notes: NotebookPen, absences: ClipboardCheck, edt: CalendarDays, travail: ClipboardList, cours: Video, infos: Megaphone,
  delegue: ListChecks, eleves: GraduationCap, enseignants: Users, classes: School, journal: ScrollText,
};

const EXTRAS: [string, string, string, LucideIcon][] = [
  ["/fonctionnalites/communication", "Actualités", "Annonces et agenda de l'école", Megaphone],
  ["/#ecoles", "Galerie", "Photos des écoles de Dakar", Camera],
  ["/services", "Services", "Inscription, import, tarifs, aide", Wrench],
  ["/demo", "Démonstration", "Essayer en un clic", Play],
];
export const SERVICES: [string, string, string, LucideIcon][] = [
  ["/inscription/ecole", "Inscrire mon établissement", "Essai gratuit, espace prêt en quelques minutes.", School],
  ["/fonctionnalites/eleves", "Import Excel", "Importer la liste des élèves depuis un fichier.", FileSpreadsheet],
  ["/espaces", "Mon espace", "Parent, élève ou établissement : se connecter ou créer son compte.", LogIn],
  ["/tarifs", "Tarifs", "Selon le nombre d'élèves, accès familles inclus.", Tag],
  ["/securite", "Sécurité des données", "Qui voit quoi, avec les preuves.", ShieldCheck],
  ["/contact", "Contact et aide", "Une question, un devis, une formation.", MessageCircle],
];

/** Accueil : 4 grandes tuiles de couleur, une par profil, qui ouvrent ses fonctionnalités. */
export function ProfileTiles() {
  return (
    <section id="explorer" className="bg-white py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-5">
        <p className="text-xs font-semibold tracking-[.2em] text-crimson uppercase">Choisissez votre profil</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-night sm:text-4xl sm:font-bold">Un espace pour chacun</h2>
        <p className="mt-2 max-w-2xl text-slate-600">Touchez une tuile pour voir ce que ce profil peut faire. Chacun ne voit que ce qui le concerne.</p>
        <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {PROFILES.map((p) => {
            const I = PROFILE_ICON[p.key];
            return (
              <Link key={p.key} href={`/pour-qui/${p.key}`}
                className={"group relative flex min-h-44 flex-col overflow-hidden rounded-3xl bg-gradient-to-br p-4 text-white shadow-lg transition duration-200 hover:-translate-y-1 hover:shadow-2xl sm:min-h-64 sm:p-6 " + p.gradient}>
                <span aria-hidden className="absolute -right-8 -bottom-8 h-32 w-32 rounded-full bg-white/10 transition group-hover:scale-125" />
                <span className="flex items-start justify-between gap-2">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/20 ring-1 ring-white/30 sm:h-14 sm:w-14"><I size={26} aria-hidden /></span>
                  <span className="hidden rounded-full bg-black/20 px-2.5 py-1 text-[11px] font-semibold sm:inline">{p.rights}</span>
                </span>
                <span className="mt-4 text-lg font-bold sm:text-2xl">{p.label}</span>
                <span className="mt-1 text-sm text-white/85">{p.short}</span>
                <span className="mt-3 hidden flex-wrap gap-1.5 sm:flex">
                  {p.features.slice(0, 3).map((f) => <span key={f.title} className="rounded-full bg-white/15 px-2.5 py-1 text-xs">{f.title}</span>)}
                </span>
                <span className="mt-auto flex items-center gap-1.5 pt-4 text-sm font-semibold">
                  {p.features.length} fonctions <ArrowRight size={16} aria-hidden className="transition group-hover:translate-x-1" />
                </span>
              </Link>
            );
          })}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {EXTRAS.map(([h, l, d, Icon]) => (
            <Link key={h} href={h} className="group flex items-center gap-3 rounded-2xl bg-night p-4 text-white ring-1 ring-white/10 transition hover:-translate-y-0.5 hover:bg-[#101a3a]">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-crimson transition group-hover:scale-110"><Icon size={20} aria-hidden /></span>
              <span className="min-w-0"><span className="block font-semibold">{l}</span><span className="block truncate text-xs text-white/60">{d}</span></span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
