import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, EyeOff, LogIn, Play } from "lucide-react";
import { FEATURE_ICON, PROFILE_ICON } from "@/components/profile-tiles";
import { PROFILES } from "@/lib/profiles";

export function generateStaticParams() { return PROFILES.map((a) => ({ profil: a.key })); }

export async function generateMetadata({ params }: { params: Promise<{ profil: string }> }) {
  const { profil } = await params;
  const a = PROFILES.find((x) => x.key === profil);
  return { title: a ? `Espace ${a.label.toLowerCase()}` : "Pour qui ?" };
}

export default async function Profile({ params }: { params: Promise<{ profil: string }> }) {
  const { profil } = await params;
  const p = PROFILES.find((x) => x.key === profil);
  if (!p) notFound();
  const I = PROFILE_ICON[p.key];
  return (
    <>
      <section className={"relative overflow-hidden bg-gradient-to-br text-white " + p.gradient}>
        <span aria-hidden className="absolute -right-20 -bottom-24 h-80 w-80 rounded-full bg-white/10" />
        <div className="relative mx-auto max-w-6xl px-5 pt-8 pb-12 sm:pt-12 sm:pb-16">
          <Link href="/#explorer" className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold hover:bg-white/25"><ArrowLeft size={16} aria-hidden /> Les 4 profils</Link>
          <div className="mt-6 flex items-center gap-4">
            <span className="grid h-16 w-16 shrink-0 place-items-center rounded-3xl bg-white/20 ring-1 ring-white/30"><I size={32} aria-hidden /></span>
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">{p.label}</h1>
              <p className="mt-1 text-white/85 sm:text-lg">{p.short}</p>
            </div>
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href={p.space} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 font-bold text-night hover:bg-white/90"><LogIn size={18} aria-hidden /> {p.spaceLabel}</Link>
            <Link href="/demo" className="inline-flex items-center gap-2 rounded-full bg-black/25 px-5 py-3 font-semibold ring-1 ring-white/30 hover:bg-black/35"><Play size={18} aria-hidden /> Essayer la démo</Link>
          </div>
        </div>
      </section>

      <section className="bg-slate-50 py-10 sm:py-14">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-xl font-semibold text-night sm:text-2xl">Ses fonctionnalités</h2>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            {p.features.map((f) => {
              const F = FEATURE_ICON[f.icon];
              const body = (
                <>
                  <span className={"grid h-11 w-11 place-items-center rounded-2xl text-white " + p.solid}><F size={20} aria-hidden /></span>
                  <span className="mt-3 font-semibold text-night">{f.title}</span>
                  <span className="mt-1 flex-1 text-sm text-slate-600">{f.text}</span>
                  {f.slug && <span className={"mt-3 inline-flex items-center gap-1 text-sm font-semibold " + p.text}>Voir en détail <ArrowRight size={15} aria-hidden className="transition group-hover:translate-x-1" /></span>}
                </>
              );
              return f.slug ? (
                <Link key={f.title} href={`/fonctionnalites/${f.slug}`} className={"group flex min-w-0 flex-col rounded-2xl bg-white p-4 ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-lg sm:p-5 hover:" + p.ring}>{body}</Link>
              ) : (
                <div key={f.title} className="flex min-w-0 flex-col rounded-2xl bg-white p-4 ring-1 ring-slate-200 sm:p-5">{body}</div>
              );
            })}
          </div>

          <h2 className="mt-12 text-xl font-semibold text-night sm:text-2xl">Ce qu&apos;il voit, et ce qu&apos;il ne voit pas</h2>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
              <p className={"font-semibold " + p.text}>Il voit</p>
              <ul className="mt-3 space-y-2">{p.sees.map((x) => <li key={x} className="flex gap-2 text-slate-700"><Check size={18} aria-hidden className={"mt-0.5 shrink-0 " + p.text} />{x}</li>)}</ul>
            </div>
            <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
              <p className="font-semibold text-slate-500">Il ne voit pas</p>
              <ul className="mt-3 space-y-2">{p.hidden.map((x) => <li key={x} className="flex gap-2 text-slate-700"><EyeOff size={18} aria-hidden className="mt-0.5 shrink-0 text-slate-400" />{x}</li>)}</ul>
            </div>
          </div>
          <p className="mt-3 text-sm text-slate-500">Ce cloisonnement est appliqué par la base de données elle-même. <Link href="/securite" className="font-semibold text-night underline underline-offset-4">Voir les preuves</Link></p>

          <div className="mt-12 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {PROFILES.filter((o) => o.key !== p.key).map((o) => {
              const O = PROFILE_ICON[o.key];
              return (
                <Link key={o.key} href={`/pour-qui/${o.key}`} className={"flex items-center gap-3 rounded-2xl bg-gradient-to-br p-4 font-semibold text-white transition hover:-translate-y-0.5 " + o.gradient}>
                  <O size={22} aria-hidden /> {o.label}
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
