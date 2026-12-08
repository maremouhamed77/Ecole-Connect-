"use client";
// Animations Motion (motion.dev), version allégée : LazyMotion + domAnimation (~15 Ko) et composants `m`.
// MotionConfig reducedMotion="user" : les animations sont coupées si l'appareil demande moins de mouvement.
import { AnimatePresence, LazyMotion, MotionConfig, domAnimation, m, useInView, useReducedMotion, type Variants } from "motion/react";
import { useEffect, useRef, useState } from "react";

export { AnimatePresence, m };

export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user" transition={{ type: "spring", stiffness: 260, damping: 30 }}>{children}</MotionConfig>
    </LazyMotion>
  );
}

const EASE = [0.22, 1, 0.36, 1] as const;

/** Apparition au défilement (une seule fois). */
export function Reveal({ children, delay = 0, y = 24, className }: { children: React.ReactNode; delay?: number; y?: number; className?: string }) {
  return (
    <m.div className={className} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }} transition={{ duration: 0.6, delay, ease: EASE }}>
      {children}
    </m.div>
  );
}

const container: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } } };
const item: Variants = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } } };

/** Grille dont les éléments apparaissent en cascade. */
export function Stagger({ children, className, as = "div" }: { children: React.ReactNode; className?: string; as?: "div" | "ul" | "ol" | "dl" }) {
  const Comp = m[as];
  return <Comp className={className} variants={container} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.15 }}>{children}</Comp>;
}
export function StaggerItem({ children, className, as = "div", hover = false }: { children: React.ReactNode; className?: string; as?: "div" | "li"; hover?: boolean }) {
  const Comp = m[as];
  return <Comp className={className} variants={item} whileHover={hover ? { y: -6, transition: { duration: 0.2 } } : undefined}>{children}</Comp>;
}

/** Élément qui flotte doucement (maquettes du hero). */
export function Float({ children, className, delay = 0, distance = 10 }: { children: React.ReactNode; className?: string; delay?: number; distance?: number }) {
  return (
    <m.div className={className} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1, y: [0, -distance, 0] }}
      transition={{ opacity: { duration: 0.6, delay }, scale: { duration: 0.6, delay }, y: { duration: 6, repeat: Infinity, ease: "easeInOut", delay } }}>
      {children}
    </m.div>
  );
}

/** Entrée de page (espaces connectés). */
export function PageEnter({ children }: { children: React.ReactNode }) {
  return (
    <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: EASE }}>{children}</m.div>
  );
}

/** Compteur animé pour les chiffres des tableaux de bord (valeur réelle affichée immédiatement si mouvement réduit). */
export function CountUp({ value, duration = 900 }: { value: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const [n, setN] = useState(value); // rendu serveur = valeur réelle (connexions lentes, sans JS)
  useEffect(() => {
    if (!inView || reduce) return;
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, reduce, value, duration]);
  return <span ref={ref}>{new Intl.NumberFormat("fr-FR").format(reduce ? value : n)}</span>;
}
