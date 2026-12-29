import Link from "next/link";
import { monthLabel, shiftMonth } from "@/lib/heures";

export function MonthNav({ month, max }: { month: string; max: string }) {
  return (
    <nav aria-label="Mois" className="mb-5 flex flex-wrap items-center gap-3">
      <Link href={`?mois=${shiftMonth(month, -1)}`} className="btn-secondary btn-sm">← Mois précédent</Link>
      <strong className="text-navy capitalize">{monthLabel(month)}</strong>
      {month < max && <Link href={`?mois=${shiftMonth(month, 1)}`} className="btn-secondary btn-sm">Mois suivant →</Link>}
    </nav>
  );
}
