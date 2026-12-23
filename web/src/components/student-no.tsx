/** Numéro d'identifiant de l'élève, affiché sous son nom partout où il apparaît. */
export function StudentNo({ value, className = "" }: { value?: string | null; className?: string }) {
  if (!value) return null;
  return <span className={"block text-xs font-normal whitespace-nowrap tabular-nums text-slate-500 " + className}>N° {value}</span>;
}
