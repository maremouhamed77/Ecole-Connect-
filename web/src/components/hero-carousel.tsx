"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";

export type Slide = { src: string; alt: string; tag?: string; caption?: string };

/** Carrousel plein cadre : les photos se succèdent en fondu avec un léger zoom. */
export function HeroCarousel({ slides, interval = 5500 }: { slides: Slide[]; interval?: number }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => setI((n) => (n + 1) % slides.length), interval);
    return () => clearTimeout(t);
  }, [i, paused, interval, slides.length]);
  return (
    <div className="absolute inset-0" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      role="region" aria-roledescription="carrousel" aria-label="Photos d'élèves et d'écoles">
      {slides.map((s, n) => (
        <div key={s.src} aria-hidden={n !== i} className={"absolute inset-0 overflow-hidden transition-opacity duration-[1400ms] ease-out " + (n === i ? "opacity-100" : "opacity-0")}>
          <img src={s.src} alt={s.alt} loading={n === 0 ? "eager" : "lazy"} fetchPriority={n === 0 ? "high" : "auto"}
            className={"h-full w-full object-cover " + (n === i ? "animate-kenburns" : "")} />
        </div>
      ))}
      {/* Légende + pagination */}
      <div className="absolute top-5 right-5 z-10 flex flex-col items-end gap-4 lg:top-auto lg:right-8 lg:bottom-6 lg:w-80">
        {slides[i].tag && <div key={i} className="hidden animate-fade-up rounded-2xl bg-ink/70 p-4 text-white ring-1 ring-white/10 backdrop-blur-md lg:block">
          <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.18em] text-crimson uppercase"><span className="h-px w-6 bg-crimson" />{slides[i].tag}</p>
          <p className="mt-1.5 text-sm font-medium">{slides[i].caption}</p>
        </div>}
        <div className="flex items-center gap-2">
          {slides.map((s, n) => (
            <button key={s.src} type="button" onClick={() => setI(n)} aria-label={`Photo ${n + 1}`} aria-current={n === i}
              className="group relative h-1.5 cursor-pointer overflow-hidden rounded-full bg-white/80 ring-1 ring-navy/25 transition-all duration-300 dark:bg-white/30 dark:ring-0"
              style={{ width: n === i ? 44 : 14 }}>
              {n === i && <span key={i} className="absolute inset-y-0 left-0 bg-electric dark:bg-crimson" style={{ animation: paused ? "none" : `progress ${interval}ms linear forwards` }} />}
            </button>
          ))}
        </div>
      </div>
      <style>{`@keyframes progress{from{width:0}to{width:100%}}`}</style>
    </div>
  );
}
