/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { CtaBand, PageHero, StatusPill } from "@/components/site";
import { AUDIENCES, MODULES } from "@/lib/site-content";

export function generateStaticParams() { return MODULES.map((m) => ({ slug: m.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const m = MODULES.find((x) => x.slug === slug);
  return { title: m ? m.title : "Fonctionnalité" };
}

export default async function ModulePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const k = MODULES.findIndex((x) => x.slug === slug);
  if (k < 0) notFound();
  const m = MODULES[k];
  const prev = MODULES[(k - 1 + MODULES.length) % MODULES.length], next = MODULES[(k + 1) % MODULES.length];
  const who = AUDIENCES.filter((a) => a.modules.includes(m.slug));
  const gallery = m.gallery ?? (m.image ? [[m.image, m.title] as [string, string]] : []);
  return (
    <>
      <PageHero eyebrow="Fonctionnalité" title={m.title} subtitle={m.short} />
      <section className="py-16">
        <div className="mx-auto max-w-6xl px-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link href="/fonctionnalites" className="inline-flex items-center gap-1.5 text-sm font-semibold text-electric hover:underline"><ArrowLeft size={16} aria-hidden /> Toutes les fonctionnalités</Link>
            <StatusPill status={m.status} />
          </div>
          <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_1.4fr]">
            <div>
              <h2 className="text-2xl font-bold text-night">Ce que vous pouvez faire</h2>
              <ul className="mt-5 space-y-3">
                {m.bullets.map((b) => <li key={b} className="flex gap-3 text-slate-700"><Check size={20} className="mt-0.5 shrink-0 text-turquoise" aria-hidden />{b}</li>)}
              </ul>
              {who.length > 0 && <>
                <h3 className="mt-10 text-sm font-semibold tracking-wider text-slate-500 uppercase">Utile pour</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {who.map((a) => <Link key={a.key} href={`/pour-qui/${a.key}`} className="rounded-full bg-sky-50 px-4 py-2 text-sm font-semibold text-navy ring-1 ring-sky-100 transition hover:bg-electric hover:text-white">{a.title.replace("Pour les ", "Les ")}</Link>)}
                </div>
              </>}
              <div className="mt-10 flex flex-wrap gap-3">
                <Link href="/demo" className="btn-primary rounded-full px-6 py-3">Essayer en démonstration</Link>
                <Link href="/tarifs" className="btn-secondary rounded-full px-6 py-3">Voir les tarifs</Link>
              </div>
            </div>
            <div className="space-y-6">
              {m.status === "disponible" && gallery.length > 0 ? gallery.map(([src, cap]) => (
                <figure key={src} className="overflow-hidden rounded-2xl bg-white shadow-lg ring-1 ring-slate-200">
                  <img src={src} alt={`${cap} (données de démonstration)`} className="block w-full" loading="lazy" />
                  <figcaption className="border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500">{cap} · capture réelle, données fictives</figcaption>
                </figure>
              )) : (
                <div className="rounded-2xl border-2 border-dashed border-violet/30 bg-gradient-to-br from-violet/5 to-electric/5 p-10 text-center">
                  <p className="font-semibold text-night">{m.status === "disponible" ? "Disponible dans la plateforme" : "Module en cours de développement"}</p>
                  <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">Nous ne montrons pas de fausse capture. Demandez une démonstration pour le voir en vrai ou connaître le calendrier.</p>
                  <Link href="/contact?type=demo" className="mt-4 inline-block text-sm font-semibold text-electric hover:underline">Demander une démonstration →</Link>
                </div>
              )}
            </div>
          </div>
          <nav aria-label="Autres fonctionnalités" className="mt-16 grid gap-4 border-t border-slate-200 pt-8 sm:grid-cols-2">
            <Link href={`/fonctionnalites/${prev.slug}`} className="group rounded-2xl p-4 ring-1 ring-slate-200 transition hover:ring-electric">
              <p className="flex items-center gap-1 text-xs text-slate-500"><ArrowLeft size={14} aria-hidden /> Précédent</p><p className="mt-1 font-semibold text-night">{prev.title}</p>
            </Link>
            <Link href={`/fonctionnalites/${next.slug}`} className="group rounded-2xl p-4 text-right ring-1 ring-slate-200 transition hover:ring-electric">
              <p className="flex items-center justify-end gap-1 text-xs text-slate-500">Suivant <ArrowRight size={14} aria-hidden /></p><p className="mt-1 font-semibold text-night">{next.title}</p>
            </Link>
          </nav>
        </div>
      </section>
      <CtaBand />
    </>
  );
}
