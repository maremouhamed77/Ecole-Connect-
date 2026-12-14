/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { ArrowRight, ArrowUpRight, BellRing, Building2, HeartHandshake, LayoutGrid, Presentation, ShieldCheck, Tag, UserPlus, Users, CalendarDays, Check, GraduationCap, MapPin, MonitorPlay, NotebookPen, Smartphone, UserCheck } from "lucide-react";
import { Reveal, Stagger, StaggerItem } from "@/components/motion";
import { SectionTitle } from "@/components/site";

// Photos libres de droits (licence Unsplash : usage commercial gratuit, sans autorisation).
// Ce sont des photos d'illustration : aucune ne montre un établissement client.
const U = (id: string, w = 900) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70`;
export const PHOTOS = {
  classe: U("photo-1632215861513-130b66fe97f4", 1200),
  lecture: U("photo-1666281134747-caa676fc2201"),
  eleves: U("photo-1632215863479-201029d93143"),
  ecole: U("photo-1622884004005-772c7dcf0742"),
  distance: U("photo-1594077810908-9ffd89d704ac"),
  etudiant: U("photo-1694175271713-a6e2cc378980", 1400) + "&crop=faces",
  etudiante: U("photo-1765650114706-6f71e3cc904a") + "&crop=faces&h=1100",
};

function Photo({ src, alt, className = "", children }: { src: string; alt: string; className?: string; children?: React.ReactNode }) {
  return (
    <figure className={"group relative overflow-hidden rounded-3xl bg-slate-200 " + className}>
      <img src={src} alt={alt} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-105" />
      {children && <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-night/85 via-night/40 to-transparent p-5 pt-16 text-white">{children}</figcaption>}
    </figure>
  );
}

const TYPES = ["Écoles élémentaires", "Collèges", "Lycées", "Instituts supérieurs", "Écoles privées laïques", "Écoles franco-arabes", "Établissements confessionnels", "Écoles de formation"];

/** Bandeau photo « écoles du Sénégal » : mosaïque + types d'établissements défilants. */
export function SenegalSchools() {
  return (
    <section id="ecoles" className="overflow-hidden bg-white py-24">
      <div className="mx-auto max-w-7xl px-5">
        <SectionTitle eyebrow="Fait pour le Sénégal" title={<>Pensé pour les écoles <span className="text-electric">de Dakar</span> et des régions</>}
          subtitle="Classes chargées, parents souvent joignables seulement par téléphone, périodes en trimestres ou semestres : ÉcoleConnect part de la réalité des établissements sénégalais." />
        <Stagger className="mt-14 grid auto-rows-[200px] gap-4 md:grid-cols-4 md:auto-rows-[220px]">
          <StaggerItem className="md:col-span-2 md:row-span-2"><Photo src={PHOTOS.classe} alt="Une enseignante lit avec ses élèves dans une salle de classe" className="h-full">
            <p className="flex items-center gap-1.5 text-xs font-medium text-turquoise"><NotebookPen size={14} aria-hidden /> Enseignants</p>
            <p className="mt-1 text-lg font-semibold">Moins de papier, plus de temps pour la classe : appel, notes et devoirs en quelques clics.</p>
          </Photo></StaggerItem>
          <StaggerItem className="md:col-span-2"><Photo src={PHOTOS.lecture} alt="Des élèves lisent ensemble leurs manuels" className="h-full">
            <p className="flex items-center gap-1.5 text-xs font-medium text-turquoise"><GraduationCap size={14} aria-hidden /> Élèves</p>
            <p className="mt-1 font-semibold">Emploi du temps, notes et devoirs toujours à portée de main.</p>
          </Photo></StaggerItem>
          <StaggerItem><Photo src={PHOTOS.ecole} alt="Mur peint d'une école au Sénégal" className="h-full">
            <p className="flex items-center gap-1.5 text-xs font-medium text-turquoise"><MapPin size={14} aria-hidden /> Sénégal</p>
            <p className="mt-1 text-sm font-semibold">Public, privé, du primaire au supérieur.</p>
          </Photo></StaggerItem>
          <StaggerItem><Photo src={PHOTOS.eleves} alt="Des lycéens en uniforme célèbrent dans la cour" className="h-full">
            <p className="flex items-center gap-1.5 text-xs font-medium text-turquoise"><UserCheck size={14} aria-hidden /> Parents</p>
            <p className="mt-1 text-sm font-semibold">Informés en temps réel de la vie de leurs enfants.</p>
          </Photo></StaggerItem>
        </Stagger>
      </div>
      <div className="relative mt-14 border-y border-slate-200 bg-slate-50 py-5 [mask-image:linear-gradient(90deg,transparent,black_10%,black_90%,transparent)]" aria-label="Types d'établissements accompagnés">
        <ul className="flex w-max animate-marquee gap-10 whitespace-nowrap">
          {[...TYPES, ...TYPES].map((t, i) => (
            <li key={i} aria-hidden={i >= TYPES.length} className="flex items-center gap-2 text-lg font-semibold text-slate-400"><span className="h-2 w-2 rounded-full bg-accent" />{t}</li>
          ))}
        </ul>
      </div>
      <p className="mx-auto mt-3 max-w-7xl px-5 text-right text-xs text-slate-400">Photos d&apos;illustration : Unsplash</p>
    </section>
  );
}

/** Section mobile : l'espace parent dans la poche. */
export function MobileSection() {
  const items: [React.ElementType, string, string][] = [
    [BellRing, "Absences et retards", "Signalés le jour même, justifiables en ligne par le parent."],
    [NotebookPen, "Notes et moyennes", "Chaque évaluation, la moyenne de l'élève et celle de la classe."],
    [CalendarDays, "Emploi du temps et agenda", "Les cours de la semaine, les réunions et les sorties."],
    [MonitorPlay, "Cours en ligne", "Rejoindre une classe virtuelle depuis le téléphone."],
  ];
  return (
    <section id="mobile" className="relative overflow-hidden bg-gradient-to-br from-sky-50 via-white to-accent-50 py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 lg:grid-cols-2">
        <div>
          <SectionTitle center={false} eyebrow="Sur téléphone" title="L'école dans la poche des parents"
            subtitle="Pas d'application à installer : ÉcoleConnect s'ouvre dans le navigateur du téléphone, même avec une connexion modeste." />
          <Stagger as="ul" className="mt-8 grid gap-4 sm:grid-cols-2">
            {items.map(([I, t, d]) => (
              <StaggerItem as="li" hover key={t} className="rounded-2xl bg-white/90 p-5 shadow-sm ring-1 ring-slate-200">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-electric/10 text-electric"><I size={20} aria-hidden /></span>
                <p className="mt-3 font-semibold text-night">{t}</p><p className="mt-1 text-sm text-slate-600">{d}</p>
              </StaggerItem>
            ))}
          </Stagger>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/connexion" className="btn-primary rounded-full px-6 py-3"><Smartphone size={18} aria-hidden /> Se connecter</Link>
            <Link href="/inscription" className="btn-secondary rounded-full px-6 py-3">Obtenir un compte <ArrowRight size={16} aria-hidden /></Link>
          </div>
        </div>
        <Reveal y={40} className="relative mx-auto h-[540px] w-full max-w-md">
          <Photo src={PHOTOS.etudiante} alt="Une étudiante travaille sur son ordinateur" className="absolute top-0 right-0 h-80 w-72 shadow-xl" />
          <div className="absolute bottom-0 left-0 w-56 rotate-[-4deg] overflow-hidden rounded-[2rem] bg-night p-2 shadow-2xl ring-1 ring-slate-300 transition duration-500 hover:rotate-0">
            <img src="/site/parent.jpg" alt="Espace parent ÉcoleConnect sur téléphone (données de démonstration)" className="block w-full rounded-[1.6rem]" />
          </div>
          <div className="glass absolute top-[58%] right-2 rounded-2xl bg-white/90 px-4 py-3 text-sm shadow-lg ring-slate-200">
            <p className="flex items-center gap-1.5 font-semibold text-night"><Check size={16} className="text-turquoise" aria-hidden /> Absence justifiée</p>
            <p className="text-xs text-slate-500">Exemple de notification</p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/** Bandeau « à distance » avec photo. */
export function DistanceBand() {
  return (
    <section id="distance" className="py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 lg:grid-cols-[1fr_1.1fr]">
        <Reveal><Photo src={PHOTOS.distance} alt="Un étudiant suit un cours sur son ordinateur portable" className="aspect-[4/3] shadow-xl" /></Reveal>
        <div>
          <SectionTitle center={false} eyebrow="Enseignement à distance" title="Les cours continuent, même hors de la classe"
            subtitle="Grève, intempéries ou révisions : l'enseignant ouvre une classe virtuelle, publie le travail à faire et récupère les copies rendues en ligne." />
          <ul className="mt-6 space-y-3 text-slate-700">
            {["Classes virtuelles en un clic, sans compte supplémentaire", "Travail à distance avec dates limites et rendus", "Suivi par les parents depuis leur espace"].map((t) => (
              <li key={t} className="flex items-start gap-2"><Check size={18} className="mt-0.5 shrink-0 text-turquoise" aria-hidden />{t}</li>
            ))}
          </ul>
          <Link href="/fonctionnalites" className="mt-8 inline-flex items-center gap-1.5 font-semibold text-electric hover:underline">Voir toutes les fonctionnalités <ArrowRight size={16} aria-hidden /></Link>
        </div>
      </div>
    </section>
  );
}

/** Grille de raccourcis vers les pages détaillées du site. */
export function ExploreGrid() {
  const tiles: [string, string, string, React.ElementType, string?][] = [
    ["/fonctionnalites", "Fonctionnalités", "Les 12 modules, un par un", LayoutGrid, "lg:col-span-2 bg-electric text-white"],
    ["/pour-qui/parents", "Parents", "Suivre ses enfants", HeartHandshake],
    ["/pour-qui/enseignants", "Enseignants", "Appel, notes, devoirs", NotebookPen],
    ["/pour-qui/administration", "Administration", "Piloter l'établissement", Building2],
    ["/pour-qui/eleves", "Élèves", "Son parcours au clair", GraduationCap],
    ["/securite", "Sécurité", "Avec les preuves", ShieldCheck, "bg-ink text-white"],
    ["/tarifs", "Tarifs", "De 50 000 à 250 000 FCFA", Tag],
    ["/demo", "Démonstration", "Essayer en un clic", Presentation, "bg-crimson text-white"],
    ["/inscription", "Créer un compte", "Établissement ou famille", UserPlus],
    ["/a-propos", "À propos", "Le projet ÉcoleConnect", Users],
  ];
  return (
    <section id="explorer" className="bg-white py-16">
      <div className="mx-auto max-w-7xl px-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-xs font-semibold tracking-[.2em] text-crimson uppercase">Accès rapide</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-night">Allez droit à ce qui vous intéresse</h2></div>
        </div>
        <Stagger className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {tiles.map(([href, t, d, I, tone]) => (
            <StaggerItem hover key={href} className={tone?.includes("col-span") ? "col-span-2 lg:col-span-2" : ""}>
              <Link href={href} className={"group flex h-full min-h-32 flex-col justify-between rounded-2xl p-4 ring-1 transition duration-200 hover:shadow-lg " + (tone ? tone.replace("lg:col-span-2 ", "") + " ring-transparent" : "bg-slate-50 text-night ring-slate-200 hover:ring-electric/40")}>
                <span className="flex items-start justify-between"><I size={24} aria-hidden className={tone ? "" : "text-electric"} /><ArrowUpRight size={18} aria-hidden className="opacity-50 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" /></span>
                <span><span className="block font-semibold">{t}</span><span className={"block text-xs " + (tone ? "text-white/75" : "text-slate-500")}>{d}</span></span>
              </Link>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}
