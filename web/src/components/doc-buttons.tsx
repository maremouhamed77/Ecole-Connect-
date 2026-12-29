import { DOC_KINDS } from "@/lib/documents";

/** Un clic : le document est numéroté, inscrit au registre et ouvert en PDF dans un nouvel onglet. */
export function DocButtons({ students, small = true }: { students: string[]; small?: boolean }) {
  return (
    <form method="post" action="/documents" target="_blank" className="flex flex-wrap gap-2">
      <input type="hidden" name="eleves" value={students.join(",")} />
      {Object.entries(DOC_KINDS).map(([k, d]) => (
        <button key={k} name="type" value={k} className={"btn-secondary " + (small ? "btn-sm" : "")}>{students.length > 1 ? d.many : d.short}</button>
      ))}
    </form>
  );
}
