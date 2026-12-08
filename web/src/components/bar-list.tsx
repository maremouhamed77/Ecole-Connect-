// Barres horizontales à une seule série : une teinte, valeur et libellé écrits en clair (pas de légende nécessaire).
export function BarList({ title, rows, format = (n) => String(n), empty = "Aucune donnée." }: {
  title: string; rows: { label: string; value: number; href?: string }[]; format?: (n: number) => string; empty?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <section className="card">
      <h2 className="font-semibold text-navy">{title}</h2>
      {!rows.length || rows.every((r) => r.value === 0) ? <p className="mt-3 text-sm text-slate-400">{empty}</p> : (
        <ul className="mt-4 space-y-3">
          {rows.map((r) => (
            <li key={r.label} className="text-sm" title={`${r.label} : ${format(r.value)}`}>
              <div className="flex justify-between gap-2"><span className="text-slate-700">{r.label}</span><span className="font-semibold tabular-nums text-slate-900">{format(r.value)}</span></div>
              <div className="mt-1 h-2.5 rounded-full bg-slate-100">
                <div className="h-full rounded-r-[4px] rounded-l-full bg-navy-600" style={{ width: `${(r.value / max) * 100}%`, minWidth: r.value ? 4 : 0 }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
