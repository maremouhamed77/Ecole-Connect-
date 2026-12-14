import Link from "next/link";
import { CtaBand, PageHero } from "@/components/site";
import { Reveal } from "@/components/motion";
import { SectionNav } from "@/components/quick-nav";
import { AUDIENCES } from "@/lib/site-content";

export const metadata = { title: "Pour qui ?" };

export default function ForWho() {
  return (
    <>
      <PageHero eyebrow="Pour qui ?" title={<>Chacun son espace, <span className="text-gradient">tous connectés</span></>}
        subtitle="Administration, enseignants, parents et élèves : des avantages concrets pour chaque profil, avec des droits adaptés." />
      <SectionNav links={AUDIENCES.map((a) => ({ id: a.key, label: a.title.replace("Pour les ", "").replace(/^./, (c) => c.toUpperCase()) }))} />
      {AUDIENCES.map((a, i) => (
        <section key={a.key} id={a.key} className={i % 2 ? "bg-slate-50 py-20" : "py-20"}>
          <Reveal className={"mx-auto grid max-w-7xl items-center gap-12 px-5 lg:grid-cols-2 " + (i % 2 ? "lg:[&>*:first-child]:order-2" : "")}>
            <div>
              <span className={"inline-block rounded-full bg-gradient-to-r px-3 py-1 text-xs font-semibold text-white " + a.color}>{a.title}</span>
              <ul className="mt-6 space-y-4">
                {a.points.map((p) => (
                  <li key={p} className="flex gap-3 text-lg text-slate-700"><span className="mt-1 text-turquoise">✓</span>{p}</li>
                ))}
              </ul>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href={`/pour-qui/${a.key}`} className="btn-primary rounded-full px-5 py-2.5">Voir le détail</Link>
                <Link href="/demo" className="btn-secondary rounded-full px-5 py-2.5">Essayer en démonstration</Link>
              </div>
            </div>
            <div className={"overflow-hidden rounded-3xl bg-gradient-to-br p-1.5 shadow-2xl " + a.color}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.image} alt={`${a.title} (données de démonstration)`} className={"block rounded-[1.2rem] " + (a.key === "parents" || a.key === "eleves" ? "mx-auto max-h-[560px]" : "w-full")} />
            </div>
          </Reveal>
        </section>
      ))}
      <CtaBand />
    </>
  );
}
