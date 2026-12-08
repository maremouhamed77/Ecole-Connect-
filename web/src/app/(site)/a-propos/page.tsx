import { CtaBand, PageHero } from "@/components/site";

export const metadata = { title: "À propos" };

export default function About() {
  return (
    <>
      <PageHero eyebrow="À propos" title={<>Faire entrer chaque école <span className="text-gradient">dans l&apos;ère numérique</span></>}
        subtitle="ÉcoleConnect est né d'un constat simple : au Sénégal comme ailleurs en Afrique, les établissements méritent des outils modernes, conçus pour leurs réalités." />
      <section className="py-20">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 lg:grid-cols-3">
          {[
            ["Notre vision", "Une éducation mieux suivie grâce à des écoles connectées : moins de papier pour les équipes, plus de visibilité pour les familles, plus de temps pour l'essentiel, l'apprentissage."],
            ["Pensé pour le terrain", "Des pages légères qui fonctionnent sur les téléphones Android d'entrée de gamme et avec une connexion limitée. Une interface en français, simple même pour les personnes peu habituées au numérique."],
            ["Un partenaire, pas un remplaçant", "ÉcoleConnect complète les outils du ministère, dont SIMEN, sans prétendre les remplacer. Toute interconnexion se fera uniquement avec les autorisations nécessaires."],
          ].map(([t, d]) => (
            <div key={t}><h2 className="text-xl font-bold text-night">{t}</h2><p className="mt-3 text-slate-600">{d}</p></div>
          ))}
        </div>
        <div className="mx-auto mt-16 max-w-4xl rounded-3xl bg-slate-50 p-8 ring-1 ring-slate-200">
          <h2 className="text-xl font-bold text-night">Nos engagements</h2>
          <ul className="mt-4 grid gap-3 text-slate-700 sm:grid-cols-2">
            <li>✓ Protection des données des mineurs (loi n° 2008-12, CDP)</li>
            <li>✓ Isolement strict des données de chaque établissement</li>
            <li>✓ Accès parents et élèves sans frais individuels</li>
            <li>✓ Aucune fonctionnalité annoncée avant d&apos;être réellement disponible</li>
            <li>✓ Démarrage au Sénégal, puis ouverture à d&apos;autres pays africains</li>
            <li>✓ Collèges, lycées, puis supérieur et formation professionnelle</li>
          </ul>
        </div>
      </section>
      <CtaBand />
    </>
  );
}
