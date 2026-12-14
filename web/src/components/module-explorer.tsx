"use client";
import Link from "next/link";
import { useState } from "react";
import type { MODULES } from "@/lib/site-content";
import { StatusPill } from "./site";
import { AnimatePresence, m as M } from "./motion";

export function ModuleExplorer({ modules }: { modules: typeof MODULES }) {
  const [i, setI] = useState(0);
  const m = modules[i];
  return (
    <div className="grid gap-8 lg:grid-cols-[320px_1fr]">
      <ul className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible">
        {modules.map((x, k) => (
          <li key={x.slug} className="shrink-0">
            <button onClick={() => setI(k)} aria-pressed={k === i}
              className={"flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left text-sm transition " +
                (k === i ? "bg-night text-white shadow-lg" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:ring-electric")}>
              <span className="font-medium">{x.title}</span>
              <span className={"h-2 w-2 shrink-0 rounded-full " + (x.status === "disponible" ? "bg-emerald-400" : "bg-violet/60")} />
            </button>
          </li>
        ))}
      </ul>
      <AnimatePresence mode="wait" initial={false}>
      <M.div key={m.slug} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }} className="rounded-3xl bg-white p-6 ring-1 ring-slate-200 sm:p-8">
        <StatusPill status={m.status} />
        <h3 className="mt-3 text-2xl font-bold text-night">{m.title}</h3>
        <p className="mt-2 text-slate-600">{m.short}</p>
        <ul className="mt-5 grid gap-2 sm:grid-cols-2">
          {m.bullets.map((b) => <li key={b} className="flex gap-2 text-sm text-slate-700"><span className="text-turquoise">✓</span>{b}</li>)}
        </ul>
        <Link href={`/fonctionnalites/${m.slug}`} className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-night px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-700">Voir la page détaillée →</Link>
        <div className="mt-7">
          {m.image && m.status === "disponible" ? (
            <div className="overflow-hidden rounded-2xl ring-1 ring-slate-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.image} alt={`${m.title} : capture réelle (données de démonstration)`} className="block w-full" />
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-dashed border-violet/30 bg-gradient-to-br from-violet/5 to-electric/5 p-8 text-center">
              <p className="font-semibold text-night">Module en cours de développement</p>
              <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
                Nous ne montrons pas de fausse capture : l&apos;interface sera présentée ici dès sa mise en service.
              </p>
              <Link href="/contact?type=demo" className="mt-4 inline-block text-sm font-semibold text-electric hover:underline">En parler lors d&apos;une démonstration →</Link>
            </div>
          )}
        </div>
      </M.div>
      </AnimatePresence>
    </div>
  );
}
