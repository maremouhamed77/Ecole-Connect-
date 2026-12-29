import Link from "next/link";
import { addSuggestions, saveRequired, toggleRequired } from "@/app/actions/dossiers";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { Badge, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { SUGGESTIONS, type RequiredDoc } from "@/lib/dossiers";
import { adapt, isAdultSchool } from "@/lib/terms";

export const metadata = { title: "Pièces demandées" };
type Level = { id: string; name: string };

function DocFields({ d, levels }: { d?: RequiredDoc; levels: Level[] }) {
  return (
    <>
      {d && <input type="hidden" name="id" value={d.id} />}
      <Field name="label" label="Pièce" required defaultValue={d?.label} placeholder="ex. Extrait de naissance" />
      <Field name="detail" label="Précision" defaultValue={d?.detail} placeholder="ex. Original et deux photocopies" />
      <Field name="level_id" label="Pour">
        <select name="level_id" aria-label="Pour" defaultValue={d?.level_id ?? ""} className="input"><option value="">Tous les niveaux</option>{levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
      </Field>
      <div className="col-span-full space-y-2 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="new_only" value="1" defaultChecked={d?.new_only} className="h-4 w-4" /> Seulement pour les nouveaux (pas les réinscriptions)</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="yearly" value="1" defaultChecked={d?.yearly} className="h-4 w-4" /> À redonner chaque année</label>
      </div>
    </>
  );
}

export default async function Pieces() {
  const { supabase, schoolId, active } = await requireRole("admin");
  const t = (x: string) => adapt(x, active.school_type), adult = isAdultSchool(active.school_type);
  const [{ data }, { data: lv }] = await Promise.all([
    supabase.from("required_documents").select("id, label, detail, level_id, new_only, yearly, active").eq("school_id", schoolId).order("position").order("label"),
    supabase.from("levels").select("id, name").eq("school_id", schoolId).order("sort_order"),
  ]);
  const docs = (data ?? []) as RequiredDoc[], levels = (lv ?? []) as Level[], known = new Set(docs.map((d) => d.label.toLowerCase()));
  const ideas = SUGGESTIONS.filter((x) => (x.adult === undefined || x.adult === adult) && !known.has(x.label.toLowerCase()));
  const on = docs.filter((d) => d.active), off = docs.filter((d) => !d.active);
  return (
    <>
      <Link href="/admin/dossiers" className="link text-sm">← Dossiers incomplets</Link>
      <PageHeader title="Pièces demandées" subtitle={t("La liste propre à votre établissement. Une pièce ajoutée ici devient manquante pour tous les élèves concernés, jusqu'à ce que vous la pointiez.")} />
      <div className="grid gap-6 *:min-w-0 lg:grid-cols-5">
        <section className="card lg:col-span-3">
          <h2 className="font-semibold text-navy">Votre liste</h2>
          {!on.length ? <p className="mt-3 text-sm text-slate-500">Aucune pièce demandée pour le moment.</p> : (
            <ul className="mt-2 divide-y divide-slate-100 text-sm">
              {on.map((d) => (
                <li key={d.id} className="py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <span className="min-w-0"><strong className="text-navy">{d.label}</strong>{d.detail && <span className="block text-slate-600">{d.detail}</span>}
                      <span className="mt-1 flex flex-wrap gap-1.5"><Badge>{levels.find((l) => l.id === d.level_id)?.name ?? "Tous les niveaux"}</Badge>{d.new_only && <Badge tone="sky">Nouveaux seulement</Badge>}{d.yearly && <Badge tone="sky">Chaque année</Badge>}</span></span>
                    <ConfirmAction action={toggleRequired} label="Ne plus demander" confirmLabel="Oui, retirer" hidden={{ id: d.id, active: "0" }} className="btn-secondary btn-sm" />
                  </div>
                  <details className="mt-2"><summary className="link w-fit text-xs">Modifier</summary>
                    <Form action={saveRequired} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><DocFields d={d} levels={levels} /><div><Submit className="btn-primary btn-sm">Enregistrer</Submit></div></Form></details>
                </li>
              ))}
            </ul>
          )}
          {off.length > 0 && <div className="mt-4 border-t border-slate-100 pt-3"><h3 className="text-sm font-semibold text-slate-700">Plus demandées</h3>
            <ul className="mt-1 text-sm">{off.map((d) => <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5"><span className="text-slate-500">{d.label}</span>
              <Form action={toggleRequired}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="active" value="1" /><Submit className="btn-secondary btn-sm">Redemander</Submit></Form></li>)}</ul></div>}
        </section>
        <div className="space-y-6 lg:col-span-2">
          {ideas.length > 0 && (
            <section className="card">
              <h2 className="font-semibold text-navy">Pièces courantes</h2>
              <Form key={ideas.length} action={addSuggestions} className="mt-3 space-y-2 text-sm">
                {ideas.map((x) => <label key={x.label} className="flex items-start gap-2"><input type="checkbox" name="label" value={x.label} className="mt-0.5 h-4 w-4 shrink-0" /><span>{x.label}{(x.new_only || x.yearly) && <span className="text-slate-500"> ({x.new_only ? "nouveaux seulement" : "chaque année"})</span>}</span></label>)}
                <div className="pt-2"><Submit>Ajouter les pièces cochées</Submit></div>
              </Form>
            </section>
          )}
          <section className="card">
            <h2 className="font-semibold text-navy">Ajouter une autre pièce</h2>
            <Form action={saveRequired} className="mt-3 grid gap-3" resetOnSuccess><DocFields levels={levels} /><div><Submit>Ajouter</Submit></div></Form>
          </section>
        </div>
      </div>
    </>
  );
}
