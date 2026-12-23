import Link from "next/link";
import { markDocuments } from "@/app/actions/dossiers";
import { DocCell } from "@/components/doc-cell";
import { Form, Submit } from "@/components/form";
import { Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import type { DocLine } from "@/lib/dossiers";
import { classOptions, currentYear } from "@/lib/school";
import { adapt } from "@/lib/terms";

export const metadata = { title: "Pointer les pièces" };

export default async function Pointage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, schoolId, active } = await requireRole("admin");
  const year = await currentYear(supabase, schoolId);
  const classes = year ? await classOptions(supabase, schoolId, year.id) : [];
  const cls = classes.find((c) => c.id === sp.classe) ?? classes[0];
  const lines: DocLine[] = [];
  for (let from = 0; cls; from += 1000) { // 60 élèves x 20 pièces dépassent la limite d'un appel
    const { data, error } = await supabase.rpc("document_status", { p_school: schoolId, p_class: cls.id }).range(from, from + 999);
    if (error) throw new Error(error.message);
    lines.push(...((data ?? []) as DocLine[]));
    if ((data ?? []).length < 1000) break;
  }
  const docs = [...new Map(lines.map((l) => [l.document_id, l.label])).entries()], by = new Map(lines.map((l) => [`${l.student_id}:${l.document_id}`, l.status]));
  const ids = [...new Set(lines.map((l) => l.student_id))];
  const { data: st } = ids.length ? await supabase.from("students").select("id, first_name, last_name, matricule").in("id", ids).order("last_name").order("first_name") : { data: [] };
  return (
    <>
      <Link href="/admin/dossiers" className="link text-sm">← Dossiers incomplets</Link>
      <PageHeader title="Pointer les pièces" subtitle="Cochez ce que vous avez reçu, puis enregistrez. Pratique avec une pile de papiers devant soi." />
      {!cls ? <Empty>Créez d&apos;abord vos classes. <Link href="/admin/classes" className="link">Préparer mon établissement</Link></Empty> : <>
        <form method="get" className="mb-5 flex flex-wrap items-end gap-3">
          <div><label htmlFor="classe" className="label">Classe</label>
            <select id="classe" name="classe" defaultValue={cls.id} className="input">{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <button className="btn-secondary">Afficher</button>
        </form>
        {!docs.length ? <Empty>{adapt("Aucun élève dans cette classe, ou aucune pièce demandée.", active.school_type)} <Link href="/admin/dossiers/pieces" className="link">Pièces demandées</Link></Empty> : (
          <Form key={cls.id} action={markDocuments}>
            <div className="card overflow-x-auto p-0">
              <table className="table">
                <thead><tr><th className="sticky left-0 z-10">{adapt("Élève", active.school_type)}</th>{docs.map(([id, l]) => <th key={id} className="min-w-28 text-center normal-case">{l}</th>)}</tr></thead>
                <tbody>
                  {(st ?? []).map((s) => (
                    <tr key={s.id}>
                      <td className="sticky left-0 z-10 max-w-40 bg-white"><Link href={`/admin/eleves/${s.id}#pieces`} className="link">{s.last_name.toUpperCase()} {s.first_name}</Link></td>
                      {docs.map(([id, l]) => {
                        const v = by.get(`${s.id}:${id}`);
                        return <td key={id} className="text-center">{!v ? <span className="text-xs text-slate-400">Pas demandé</span> : v === "dispense" ? <span className="text-xs text-slate-500">Dispensé</span>
                          : <DocCell id={`${s.id}:${id}`} received={v === "recu"} label={`${l}, ${s.first_name} ${s.last_name}`} />}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4"><Submit>Enregistrer le pointage</Submit></div>
          </Form>
        )}
      </>}
    </>
  );
}
