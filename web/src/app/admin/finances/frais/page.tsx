import { addFee, deleteFee } from "@/app/actions/finances";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { FEES_STAFF } from "@/lib/staff";
import type { FeeItem } from "@/lib/finances";
import { fmtDate, fmtXof } from "@/lib/format";
import { classOptions, currentYear } from "@/lib/school";

export const metadata = { title: "Frais et échéances" };

export default async function Fees() {
  const { supabase, schoolId } = await requireRole("admin", FEES_STAFF);
  const year = await currentYear(supabase, schoolId);
  const [classes, { data: levels }, { data }] = await Promise.all([
    classOptions(supabase, schoolId, year?.id), supabase.from("levels").select("id, name").eq("school_id", schoolId).order("sort_order"),
    supabase.from("fee_items").select("id, label, amount_xof, due_on, class_id, level_id").eq("school_id", schoolId).eq("academic_year_id", year?.id ?? "00000000-0000-0000-0000-000000000000").order("due_on").order("label"),
  ]);
  const items = (data ?? []) as FeeItem[];
  const scope = (i: FeeItem) => i.class_id ? classes.find((c) => c.id === i.class_id)?.name ?? "Une classe" : i.level_id ? levels?.find((l) => l.id === i.level_id)?.name ?? "Un niveau" : "Toute l'école";
  return (
    <>
      <PageHeader title="Frais et échéances" subtitle={`Ce que chaque élève doit payer${year ? ` en ${year.label}` : ""}, et à quelle date.`} />
      <section className="card">
        <h2 className="mb-4 font-semibold text-navy">Ajouter un frais</h2>
        <Form action={addFee} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6" resetOnSuccess>
          <Field name="label" label="Nom" required placeholder="ex. Mensualité" className="lg:col-span-2" />
          <Field name="amount" label="Montant (FCFA)" required placeholder="35 000" />
          <Field name="due_on" label="À payer avant le" type="date" required />
          <Field name="times" label="Nombre de mois" type="number" defaultValue={1} hint="9 pour neuf mensualités" />
          <Field name="scope" label="Concerne">
            <select id="f-scope" name="scope" className="input" defaultValue="">
              <option value="">Toute l&apos;école</option>
              <optgroup label="Un niveau">{(levels ?? []).map((l) => <option key={l.id} value={`niveau:${l.id}`}>{l.name}</option>)}</optgroup>
              <optgroup label="Une classe">{classes.map((c) => <option key={c.id} value={`classe:${c.id}`}>{c.name}</option>)}</optgroup>
            </select>
          </Field>
          <div className="lg:col-span-6"><Submit>Ajouter</Submit></div>
        </Form>
      </section>
      <h2 className="mt-8 mb-3 font-semibold text-navy">Frais de l&apos;année</h2>
      {!items.length ? <Empty>Aucun frais pour le moment.</Empty> : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>Frais</th><th>Concerne</th><th>À payer avant le</th><th className="text-right">Montant</th><th /></tr></thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id}><td className="font-medium text-navy">{i.label}</td><td>{scope(i)}</td><td>{fmtDate(i.due_on)}</td>
                  <td className="text-right whitespace-nowrap tabular-nums">{fmtXof(i.amount_xof)}</td>
                  <td className="text-right"><ConfirmAction action={deleteFee} label="Retirer" confirmLabel="Confirmer" hidden={{ id: i.id }} /></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
