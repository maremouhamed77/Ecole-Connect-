import Link from "next/link";
import { Stagger, StaggerItem } from "@/components/motion";
import { PageHero } from "@/components/site";
import { fmtXof } from "@/lib/format";
import { publicPlans } from "@/lib/plans";
import { MODULES } from "@/lib/site-content";

export const metadata = { title: "Tarifs" };

export default async function Pricing() {
  const plans = await publicPlans();
  const allFeatures = [...new Set(plans.flatMap((p) => p.features))];
  return (
    <>
      <PageHero eyebrow="Tarifs" title={<>Un prix clair, <span className="text-gradient">adapté à votre taille</span></>}
        subtitle="De 50 000 à 250 000 FCFA par mois selon la taille de l'établissement. Accès parents et élèves inclus. Aucun paiement en ligne n'est demandé sur ce site : nous établissons ensemble votre abonnement." />
      <section className="-mt-12 pb-20">
        <Stagger className="relative mx-auto grid max-w-7xl gap-5 px-5 sm:grid-cols-2 lg:grid-cols-4">
          {plans.map((p) => (
            <StaggerItem key={p.id} hover className={"flex flex-col rounded-3xl p-7 shadow-xl " + (p.highlighted ? "bg-night text-white ring-2 ring-electric" : "bg-white ring-1 ring-slate-200")}>
              {p.highlighted && <span className="mb-3 w-fit rounded-full bg-electric hover:bg-[#1D4ED8] px-3 py-1 text-xs font-semibold">Le plus adapté aux lycées</span>}
              <p className={"text-lg font-semibold " + (p.highlighted ? "text-turquoise" : "text-electric")}>{p.name}</p>
              <p className="mt-4 text-4xl font-bold">{p.monthly_price_xof == null ? "Sur devis" : fmtXof(p.monthly_price_xof)}</p>
              <p className={"text-sm " + (p.highlighted ? "text-white/60" : "text-slate-500")}>
                {p.monthly_price_xof == null ? "Tarif personnalisé" : "par mois"} · {p.max_students ? `jusqu'à ${p.max_students} élèves` : "élèves illimités"}
              </p>
              {p.description && <p className={"mt-4 text-sm " + (p.highlighted ? "text-white/70" : "text-slate-600")}>{p.description}</p>}
              <ul className="mt-5 flex-1 space-y-2 text-sm">
                {p.features.map((f) => <li key={f} className="flex gap-2"><span className="text-turquoise">✓</span>{f}</li>)}
              </ul>
              <Link href={`/contact?type=${p.monthly_price_xof == null ? "devis" : "inscription"}&formule=${p.code}`}
                className={"mt-7 rounded-full px-5 py-3 text-center font-semibold " + (p.highlighted ? "bg-electric hover:bg-[#1D4ED8] hover:brightness-110" : "bg-night text-white hover:bg-navy-700")}>
                {p.monthly_price_xof == null ? "Demander un devis" : "Choisir cette formule"}
              </Link>
            </StaggerItem>
          ))}
        </Stagger>
      </section>

      <section className="bg-slate-50 py-20">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-center text-3xl font-bold text-night">Comparer les formules</h2>
          <div className="mt-10 overflow-x-auto rounded-2xl bg-white ring-1 ring-slate-200">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="bg-night text-white"><th className="p-4 text-left">Inclus</th>{plans.map((p) => <th key={p.id} className="p-4">{p.name}</th>)}</tr></thead>
              <tbody>
                <tr className="border-t border-slate-100"><td className="p-4">Nombre d&apos;élèves</td>{plans.map((p) => <td key={p.id} className="p-4 text-center">{p.max_students ? `≤ ${p.max_students}` : "Illimité"}</td>)}</tr>
                {MODULES.map((m) => (
                  <tr key={m.slug} className="border-t border-slate-100">
                    <td className="p-4">{m.title} {m.status !== "disponible" && <span className="text-xs text-violet">(en développement)</span>}</td>
                    {plans.map((p) => <td key={p.id} className="p-4 text-center text-turquoise">✓</td>)}
                  </tr>
                ))}
                {allFeatures.map((f) => (
                  <tr key={f} className="border-t border-slate-100"><td className="p-4">{f}</td>
                    {plans.map((p) => <td key={p.id} className="p-4 text-center">{p.features.includes(f) ? <span className="text-turquoise">✓</span> : <span className="text-slate-300">—</span>}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-6 text-center text-sm text-slate-500">
            Paiement de l&apos;abonnement par virement, espèces ou mobile money sur facture. Le paiement en ligne Wave / Orange Money sera proposé après intégration avec un prestataire agréé.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/contact?type=demo" className="rounded-full bg-electric hover:bg-[#1D4ED8] px-6 py-3 font-semibold text-white">Demander une démonstration</Link>
            <Link href="/contact?type=devis" className="rounded-full bg-white px-6 py-3 font-semibold text-night ring-1 ring-slate-300">Demander un devis</Link>
          </div>
        </div>
      </section>
    </>
  );
}
