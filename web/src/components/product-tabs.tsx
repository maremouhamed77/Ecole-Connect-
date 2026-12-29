"use client";
import { useState } from "react";
import { AnimatePresence, m } from "./motion";

const TABS = [
  { key: "admin", label: "Administration", src: "/site/admin.jpg", text: "Effectifs, classes, alertes et dernières activités de l'établissement." },
  { key: "enseignant", label: "Enseignant", src: "/site/enseignant.jpg", text: "Ses classes, ses matières et ses listes d'élèves." },
  { key: "parent", label: "Parent/Tuteur", src: "/site/parent.jpg", text: "Tous ses enfants, leur classe, leurs matières et leurs enseignants.", mobile: true },
  { key: "eleve", label: "Élève", src: "/site/eleve.jpg", text: "Son parcours scolaire, clair et en lecture seule.", mobile: true },
];

export function ProductTabs() {
  const [i, setI] = useState(0);
  const t = TABS[i];
  return (
    <div>
      <div role="tablist" className="mx-auto flex w-fit flex-wrap justify-center gap-1 rounded-full bg-white/5 p-1 ring-1 ring-white/10">
        {TABS.map((x, k) => (
          <button key={x.key} role="tab" aria-selected={k === i} onClick={() => setI(k)}
            className={"rounded-full px-4 py-2 text-sm font-medium transition " + (k === i ? "bg-white text-night shadow" : "text-white/70 hover:text-white")}>
            {x.label}
          </button>
        ))}
      </div>
      <p className="mt-5 text-center text-white/70">{t.text}</p>
      <AnimatePresence mode="wait" initial={false}>
      <m.div key={t.key} className="mt-8" initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.99 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}>
        <div className={"mx-auto overflow-hidden rounded-2xl shadow-2xl shadow-black/50 ring-1 ring-white/15 " + (t.mobile ? "max-w-xs" : "max-w-5xl")}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={t.src} alt={`Espace ${t.label} (données de démonstration)`} className="block w-full" />
        </div>
        <p className="mt-3 text-center text-xs text-white/40">Captures réelles de la plateforme, avec des données de démonstration fictives.</p>
      </m.div>
      </AnimatePresence>
    </div>
  );
}
