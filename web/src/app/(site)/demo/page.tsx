import { demoLogin } from "@/app/(site)/actions";
import { CtaBand, PageHero } from "@/components/site";
import { Stagger, StaggerItem } from "@/components/motion";

export const metadata = { title: "Démonstration" };

const SPACES = [
  { role: "admin", title: "Administration", who: "Fatou Sall, proviseure (fictive)", img: "/site/admin.jpg", desc: "Tableau de bord, élèves, enseignants, classes, coefficients, import Excel." },
  { role: "teacher", title: "Enseignant", who: "Ousmane Ndiaye, mathématiques (fictif)", img: "/site/enseignant.jpg", desc: "Ses classes, ses matières et ses listes d'élèves." },
  { role: "parent", title: "Parent", who: "Mamadou Diop, 2 enfants (fictif)", img: "/site/parent.jpg", desc: "Le suivi de ses deux enfants, sur téléphone." },
  { role: "student", title: "Élève", who: "Awa Diop, Terminale S2 (fictive)", img: "/site/eleve.jpg", desc: "Sa classe, ses matières et ses enseignants." },
];

export default async function Demo({ searchParams }: { searchParams: Promise<{ indisponible?: string }> }) {
  const { indisponible } = await searchParams;
  const enabled = process.env.DEMO_LOGIN_ENABLED === "true";
  return (
    <>
      <PageHero eyebrow="Démonstration interactive" title={<>Essayez ÉcoleConnect <span className="text-gradient">en un clic</span></>}
        subtitle="Entrez dans chacun des quatre espaces d'un lycée de démonstration. Toutes les personnes et données sont fictives et réinitialisées régulièrement." />
      <section className="bg-slate-50 py-20">
        <div className="mx-auto max-w-7xl px-5">
          {(indisponible || !enabled) && (
            <p className="mb-8 rounded-2xl bg-amber-50 px-5 py-4 text-center text-amber-900 ring-1 ring-amber-200">
              La démonstration en libre accès n&apos;est pas ouverte sur cet environnement. <a href="/contact?type=demo" className="font-semibold underline">Demandez une démonstration guidée</a>.
            </p>
          )}
          <Stagger className="grid gap-6 md:grid-cols-2">
            {SPACES.map((s) => (
              <StaggerItem key={s.role} className="flex"><form key={s.role} action={demoLogin} className="group flex w-full flex-col overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-1 hover:shadow-xl">
                <input type="hidden" name="role" value={s.role} />
                <div className="h-56 overflow-hidden bg-night">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.img} alt="" className="w-full object-cover object-top opacity-90 transition group-hover:scale-[1.02]" />
                </div>
                <div className="flex flex-1 flex-col p-6">
                  <p className="text-xs font-semibold tracking-widest text-electric uppercase">Espace {s.title}</p>
                  <p className="mt-1 text-sm text-slate-500">{s.who}</p>
                  <p className="mt-3 flex-1 text-slate-700">{s.desc}</p>
                  <button disabled={!enabled} className="mt-5 rounded-full bg-night px-5 py-3 font-semibold text-white transition hover:bg-electric disabled:opacity-40">
                    Entrer dans l&apos;espace {s.title.toLowerCase()} →
                  </button>
                </div>
              </form></StaggerItem>
            ))}
          </Stagger>
          <p className="mt-8 text-center text-sm text-slate-500">Badge « DÉMONSTRATION » affiché en permanence dans les espaces de démo.</p>
        </div>
      </section>
      <CtaBand />
    </>
  );
}
