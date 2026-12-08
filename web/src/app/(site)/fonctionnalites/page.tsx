import { ModuleExplorer } from "@/components/module-explorer";
import { CtaBand, PageHero } from "@/components/site";
import { MODULES } from "@/lib/site-content";

export const metadata = { title: "Fonctionnalités" };

export default function Features() {
  const ok = MODULES.filter((m) => m.status === "disponible").length;
  return (
    <>
      <PageHero eyebrow="Fonctionnalités" title={<>Toute la vie scolaire, <span className="text-gradient">un seul outil</span></>}
        subtitle={`Dix modules reliés entre eux. ${ok} sont déjà en service ; les autres sont en développement et clairement signalés.`} />
      <section className="bg-slate-50 py-20">
        <div className="mx-auto max-w-7xl px-5"><ModuleExplorer modules={MODULES} /></div>
      </section>
      <CtaBand />
    </>
  );
}
