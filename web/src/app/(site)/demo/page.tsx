import Link from "next/link";
import { BookOpen, CalendarDays, ClipboardCheck, GraduationCap, LayoutDashboard, MousePointerClick, RotateCcw, ShieldCheck, UserRound, Users } from "lucide-react";
import { demoLogin } from "@/app/(site)/actions";
import { DemoEnter } from "@/components/demo-enter";

export const metadata = { title: "Démonstration", description: "Essayez les quatre espaces d'ÉcoleConnect en un clic, sans créer de compte." };

const SPACES = [
  {
    role: "parent", tour: "parent", title: "Parent/Tuteur", icon: Users, ring: "from-crimson to-orange-400",
    who: "Mamadou Diop, papa d'Awa et Moussa (fictif)",
    desc: "Notes et moyennes de ses enfants, absences à justifier, emploi du temps, informations de l'école.",
    shots: [["notes", "Notes"], ["absences", "Absences"], ["edt", "Emploi du temps"]],
  },
  {
    role: "student", tour: "eleve", title: "Élève", icon: GraduationCap, ring: "from-violet-500 to-fuchsia-500",
    who: "Awa Diop, Terminale S2 (fictive)",
    desc: "Ses notes, son travail à faire, ses cours en ligne et son emploi du temps.",
    shots: [["notes", "Notes"], ["travail", "Travail à faire"], ["cours", "Cours en ligne"]],
  },
  {
    role: "teacher", tour: "prof", title: "Enseignant", icon: BookOpen, ring: "from-emerald-400 to-teal-500",
    who: "Ousmane Ndiaye, mathématiques (fictif)",
    desc: "Faire l'appel, saisir les notes d'un contrôle, donner du travail, lancer un cours en ligne.",
    shots: [["appel", "Appel"], ["saisie", "Saisie des notes"], ["edt", "Emploi du temps"]],
  },
  {
    role: "admin", tour: "admin", title: "Administration", icon: LayoutDashboard, ring: "from-electric to-sky-400",
    who: "Fatou Sall, proviseure (fictive)",
    desc: "Tableau de bord, élèves et classes, absences à valider, emplois du temps, journal des actions.",
    shots: [["eleves", "Élèves"], ["absences", "Absences"], ["journal", "Journal"]],
  },
] as const;

const STEPS = [
  { icon: MousePointerClick, title: "Un clic suffit", text: "Choisissez un profil : vous entrez directement dans son espace, sans inscription ni mot de passe." },
  { icon: UserRound, title: "Un lycée fictif", text: "Lycée Démo ÉcoleConnect à Dakar : 72 élèves, 10 enseignants, des notes et des absences inventées." },
  { icon: RotateCcw, title: "Remis à zéro chaque nuit", text: "Testez tout librement : ajoutez des notes, faites l'appel. Tout est effacé et recréé chaque nuit." },
  { icon: ShieldCheck, title: "Séparé des vraies écoles", text: "La démonstration est un établissement à part : les règles d'isolement empêchent tout accès aux données réelles." },
];

export default async function Demo({ searchParams }: { searchParams: Promise<{ indisponible?: string }> }) {
  const { indisponible } = await searchParams;
  return (
    <div className="bg-ink text-white">
      <section className="relative overflow-hidden pt-16 pb-14 sm:pt-24">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -top-40 left-1/4 h-[30rem] w-[30rem] rounded-full bg-electric/25 blur-[120px]" />
          <div className="absolute top-10 -right-24 h-96 w-96 rounded-full bg-crimson/20 blur-[120px]" />
        </div>
        <div className="relative mx-auto max-w-6xl px-5 text-center">
          <p className="animate-fade-up text-xs font-bold tracking-[.25em] text-crimson uppercase">Démonstration</p>
          <h1 className="animate-fade-up mt-4 text-4xl leading-[1.02] font-extrabold tracking-tight uppercase sm:text-6xl lg:text-7xl">
            Entrez dans l&apos;école.<br /><span className="text-white/50">Sans compte.</span>
          </h1>
          <p className="animate-fade-up mx-auto mt-6 max-w-2xl text-lg text-white/70">
            Choisissez un profil : vous quittez votre compte et découvrez ÉcoleConnect de l&apos;intérieur, comme un parent/tuteur, un élève, un enseignant ou la direction.
          </p>
          <div className="animate-fade-up mt-8 flex flex-wrap justify-center gap-3">
            {SPACES.map((s) => (
              <a key={s.role} href={`#${s.role}`} className="group flex items-center gap-2.5 rounded-full bg-white/5 py-1.5 pr-4 pl-1.5 ring-1 ring-white/10 transition hover:bg-white/10">
                <span className={`grid size-9 place-items-center rounded-full bg-gradient-to-br ${s.ring}`}><s.icon className="size-4.5" /></span>
                <span className="font-semibold">{s.title}</span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-20">
        {indisponible && (
          <p className="mb-8 rounded-2xl bg-amber-400/10 px-5 py-4 text-center text-amber-200 ring-1 ring-amber-400/30">
            La démonstration est momentanément indisponible (remise à zéro en cours). Réessayez dans une minute, ou{" "}
            <Link href="/contact?type=demo" className="font-semibold underline">contactez l&apos;équipe</Link>.
          </p>
        )}
        <div className="space-y-8">
          {SPACES.map((s, i) => (
            <form key={s.role} id={s.role} action={demoLogin}
              className="grid scroll-mt-28 overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#0E1A38] to-[#070E24] ring-1 ring-white/10 lg:grid-cols-2">
              <input type="hidden" name="role" value={s.role} />
              <div className={`flex flex-col p-6 sm:p-10 ${i % 2 ? "lg:order-2" : ""}`}>
                <div className="flex items-center gap-4">
                  <span className={`grid size-16 shrink-0 place-items-center rounded-full bg-gradient-to-br p-[3px] ${s.ring}`}>
                    <span className="grid size-full place-items-center rounded-full bg-ink"><s.icon className="size-7" /></span>
                  </span>
                  <div>
                    <p className="text-xs font-bold tracking-widest text-crimson uppercase">Espace {s.title}</p>
                    <p className="mt-1 text-sm text-white/60">{s.who}</p>
                  </div>
                </div>
                <p className="mt-6 text-lg text-white/85">{s.desc}</p>
                <div className="mt-6 grid grid-cols-3 gap-3">
                  {s.shots.map(([file, label]) => (
                    <figure key={file} className="overflow-hidden rounded-xl bg-white/5 ring-1 ring-white/10">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/site/tour/${s.tour}-${file}-m.jpg`} alt={`${s.title} : ${label}`} loading="lazy" className="aspect-[3/4] w-full object-cover object-top" />
                      <figcaption className="px-2 py-1.5 text-center text-xs text-white/70">{label}</figcaption>
                    </figure>
                  ))}
                </div>
                <div className="mt-8 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
                  <DemoEnter label={`Entrer comme ${s.title.toLowerCase()}`} />
                  <span className="text-sm text-white/50">Aucune inscription demandée</span>
                </div>
                {s.role === "admin" && (
                  <div className="mt-6 border-t border-white/10 pt-5">
                    <p className="text-sm text-white/60">Chaque membre de l&apos;équipe a son propre accès :</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {[["surveillant", "Entrer comme surveillant"], ["comptable", "Entrer comme comptable"]].map(([role, label]) => (
                        <button key={role} name="role" value={role} className="rounded-full px-4 py-2 text-sm font-semibold ring-1 ring-white/25 transition hover:bg-white/10">{label}</button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className={`relative hidden min-h-80 lg:block ${i % 2 ? "lg:order-1" : ""}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/site/tour/${s.tour}-accueil.jpg`} alt={`Accueil de l'espace ${s.title}`} loading={i ? "lazy" : "eager"}
                  className="absolute inset-0 size-full object-cover object-left-top" />
                <div className={`absolute inset-0 ${i % 2 ? "bg-gradient-to-l" : "bg-gradient-to-r"} from-[#0E1A38] via-transparent to-transparent`} />
              </div>
            </form>
          ))}
        </div>
      </section>

      <section className="border-t border-white/10 bg-[#070E24] py-16">
        <div className="mx-auto grid max-w-6xl gap-6 px-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s) => (
            <div key={s.title} className="rounded-2xl bg-white/5 p-6 ring-1 ring-white/10">
              <span className="grid size-11 place-items-center rounded-full bg-crimson/15 text-crimson"><s.icon className="size-5" /></span>
              <h2 className="mt-4 font-bold">{s.title}</h2>
              <p className="mt-2 text-sm text-white/65">{s.text}</p>
            </div>
          ))}
        </div>
        <div className="mx-auto mt-12 flex max-w-6xl flex-col items-center gap-4 px-5 text-center">
          <p className="text-white/70">Convaincu ? Mettez ÉcoleConnect en place dans votre établissement.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/super-admin/etablissements" className="rounded-full bg-white px-6 py-3 font-bold text-ink transition hover:bg-white/90">Inscrire un établissement</Link>
            <Link href="/contact" className="inline-flex items-center gap-2 rounded-full px-6 py-3 font-semibold ring-1 ring-white/25 transition hover:bg-white/10">
              <CalendarDays className="size-4" /> Parler à l&apos;équipe
            </Link>
            <Link href="/tarifs" className="inline-flex items-center gap-2 rounded-full px-6 py-3 font-semibold ring-1 ring-white/25 transition hover:bg-white/10">
              <ClipboardCheck className="size-4" /> Voir les tarifs
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
