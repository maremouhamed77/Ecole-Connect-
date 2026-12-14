/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { CtaBand, PageHero } from "@/components/site";
import { AUDIENCES, MODULES } from "@/lib/site-content";

export function generateStaticParams() { return AUDIENCES.map((a) => ({ profil: a.key })); }

export async function generateMetadata({ params }: { params: Promise<{ profil: string }> }) {
  const { profil } = await params;
  const a = AUDIENCES.find((x) => x.key === profil);
  return { title: a ? a.title : "Pour qui ?" };
}

export default async function Profile({ params }: { params: Promise<{ profil: string }> }) {
  const { profil } = await params;
  const a = AUDIENCES.find((x) => x.key === profil);
  if (!a) notFound();
  const mods = a.modules.map((s) => MODULES.find((m) => m.slug === s)!).filter(Boolean);
  const others = AUDIENCES.filter((x) => x.key !== a.key);
  const phone = a.key === "parents" || a.key === "eleves";
  return (
    <>
      <PageHero eyebrow="Pour qui ?" title={a.title} subtitle={a.intro} />
      <section className="py-16">
        <div className="mx-auto max-w-6xl px-5">
          <Link href="/pour-qui" className="inline-flex items-center gap-1.5 text-sm font-semibold text-electric hover:underline"><ArrowLeft size={16} aria-hidden /> Tous les profils</Link>
          <div className="mt-8 grid items-start gap-12 lg:grid-cols-2">
            <div>
              <h2 className="text-2xl font-bold text-night">Ce que ÉcoleConnect change au quotidien</h2>
              <ul className="mt-6 space-y-3">{a.points.map((p) => <li key={p} className="flex gap-3 text-lg text-slate-700"><Check size={22} className="mt-0.5 shrink-0 text-turquoise" aria-hidden />{p}</li>)}</ul>
              <div className="mt-10 flex flex-wrap gap-3">
                <Link href="/demo" className="btn-primary rounded-full px-6 py-3">Essayer cet espace</Link>
                <Link href="/inscription" className="btn-secondary rounded-full px-6 py-3">Obtenir un compte</Link>
              </div>
            </div>
            <div className={"overflow-hidden rounded-3xl bg-gradient-to-br p-1.5 shadow-2xl " + a.color}>
              <img src={a.image} alt={`${a.title} (données de démonstration)`} className={"block rounded-[1.2rem] " + (phone ? "mx-auto max-h-[560px]" : "w-full")} />
            </div>
          </div>

          <h2 className="mt-20 text-2xl font-bold text-night">Les fonctionnalités à découvrir</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {mods.map((m) => (
              <Link key={m.slug} href={`/fonctionnalites/${m.slug}`} className="group flex flex-col rounded-2xl bg-white p-5 ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-lg hover:ring-electric/40">
                <p className="font-semibold text-night">{m.title}</p>
                <p className="mt-1 flex-1 text-sm text-slate-600">{m.short}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-crimson">En savoir plus <ArrowRight size={15} className="transition group-hover:translate-x-1" aria-hidden /></span>
              </Link>
            ))}
          </div>

          <div className="mt-16 rounded-3xl bg-slate-50 p-6 ring-1 ring-slate-200">
            <p className="text-sm font-semibold text-slate-500">Voir aussi</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {others.map((o) => <Link key={o.key} href={`/pour-qui/${o.key}`} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy ring-1 ring-slate-200 hover:ring-electric">{o.title}</Link>)}
              <Link href="/securite#roles" className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy ring-1 ring-slate-200 hover:ring-electric">Qui voit quoi ? (sécurité)</Link>
            </div>
          </div>
        </div>
      </section>
      <CtaBand />
    </>
  );
}
