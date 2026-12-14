import Link from "next/link";
import { CountUp } from "./motion";

export function Logo({ size = 36, light = false }: { size?: number; light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.svg" width={size} height={size} alt="" />
      <span className={"text-lg font-bold tracking-tight " + (light ? "text-white" : "text-navy")}>
        École<span className={light ? "text-sky" : "text-navy-600"}>Connect</span>
      </span>
    </span>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-navy">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, href, tone = "navy" }: {
  label: string; value: React.ReactNode; hint?: string; href?: string; tone?: "navy" | "sky" | "accent" | "muted";
}) {
  const colors = { navy: "text-navy", sky: "text-navy-600", accent: "text-amber-600", muted: "text-slate-400" };
  const body = (
    <div className="card h-full">
      <p className="flex items-center justify-between gap-2 text-sm text-slate-500">{label}{href && <span aria-hidden className="grid size-6 place-items-center rounded-full bg-white/10 text-xs text-white/70">→</span>}</p>
      <p className={"mt-1 text-3xl font-bold tabular-nums " + colors[tone]}>{typeof value === "number" ? <CountUp value={value} /> : value}</p>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
  return href ? <Link href={href} className="block transition duration-200 hover:-translate-y-0.5 hover:shadow-lg">{body}</Link> : body;
}

export function Badge({ children, tone = "slate" }: { children: React.ReactNode; tone?: "slate" | "green" | "amber" | "red" | "sky" }) {
  const map = {
    slate: "bg-slate-100 text-slate-700", green: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
    amber: "bg-accent-50 text-amber-800 ring-1 ring-amber-200", red: "bg-red-50 text-red-700 ring-1 ring-red-200",
    sky: "bg-sky-100 text-navy-600",
  };
  return <span className={"badge " + map[tone]}>{children}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border-2 border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">{children}</div>;
}

/** Module prévu mais pas encore développé : clairement signalé, aucune donnée inventée. */
export function ComingSoon({ title, step, items }: { title: string; step: string; items: string[] }) {
  return (
    <div className="card max-w-2xl">
      <Badge tone="amber">En préparation · {step}</Badge>
      <h2 className="mt-3 text-xl font-bold text-navy">{title}</h2>
      <p className="mt-2 text-sm text-slate-600">
        Ce module fait partie des prochaines étapes du développement. Aucune donnée n&apos;est simulée ici.
      </p>
      <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-slate-600">
        {items.map((i) => <li key={i}>{i}</li>)}
      </ul>
    </div>
  );
}

export function DemoBanner() {
  return (
    <div className="bg-accent-50 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
      Établissement de DÉMONSTRATION : toutes les personnes et données affichées sont fictives.
    </div>
  );
}
