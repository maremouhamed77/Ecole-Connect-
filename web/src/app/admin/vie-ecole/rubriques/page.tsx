import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";
import { deleteSection, moveSection, saveSection, toggleSection } from "@/app/actions/vie-ecole";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { LifeIcon, LIFE_ICONS, lifeGradient } from "@/components/life-icon";
import { Badge, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { adapt, isAdultSchool } from "@/lib/terms";
import { loadSections, type Audience } from "@/lib/vie-ecole";

export const metadata = { title: "Rubriques de la vie de l'école" };

export default async function LifeSectionsAdmin({ searchParams }: { searchParams: Promise<{ modifier?: string }> }) {
  const [{ modifier }, { supabase, schoolId, active }] = await Promise.all([searchParams, requireRole("admin")]);
  const sections = await loadSections(supabase, schoolId, true);
  const edit = sections.find((s) => s.id === modifier);
  const custom = (kind: string) => ["activites", "sortie", "parrainage"].includes(kind);
  const adult = isAdultSchool(active.school_type);
  const publics = ([["student", "Élèves"], ["parent", "Parents"], ["teacher", "Enseignants"]] as [Audience, string][]).filter(([k]) => !(adult && k === "parent"))
    .map(([k, l]) => [k, adapt(l, active.school_type)] as const);
  const seenBy = (a: Audience[]) => publics.every(([k]) => a.includes(k)) ? null : publics.filter(([k]) => a.includes(k)).map(([, l]) => l).join(", ");
  return (
    <>
      <PageHeader title="Rubriques de la vie de l'école" subtitle="Choisissez ce que votre établissement affiche : renommez, masquez, changez l'ordre ou ajoutez vos propres rubriques." />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <ul className="space-y-3">
          {sections.map((s, i) => (
            <li key={s.id} className={"card flex flex-wrap items-center gap-3 " + (s.visible ? "" : "opacity-70")}>
              <span className={"grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white " + lifeGradient(i)}><LifeIcon name={s.icon} size={22} /></span>
              <div className="min-w-40 flex-1">
                <p className="font-semibold text-navy"><span>{adapt(s.title, active.school_type)}</span> {!s.visible && <Badge>Masquée</Badge>}</p>
                {s.intro && <p className="text-sm text-slate-500">{adapt(s.intro, active.school_type)}</p>}
                {seenBy(s.audience) && <p className="mt-1 text-xs text-slate-500">Visible par : {seenBy(s.audience)}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {([["up", "Monter", ArrowUp, i > 0], ["down", "Descendre", ArrowDown, i < sections.length - 1]] as const).map(([dir, label, I, on]) => on && (
                  <Form key={dir} action={moveSection}>
                    <input type="hidden" name="id" value={s.id} /><input type="hidden" name="dir" value={dir} />
                    <Submit className="btn-secondary btn-sm"><I size={16} aria-hidden /><span className="sr-only">{label} {s.title}</span></Submit>
                  </Form>
                ))}
                <Link href={`?modifier=${s.id}#rubrique`} className="btn-secondary btn-sm">Modifier</Link>
                <Form action={toggleSection}>
                  <input type="hidden" name="id" value={s.id} /><input type="hidden" name="visible" value={s.visible ? "0" : "1"} />
                  <Submit className="btn-secondary btn-sm">{s.visible ? "Masquer" : "Afficher"}</Submit>
                </Form>
                {custom(s.kind) && <ConfirmAction action={deleteSection} hidden={{ id: s.id }} label="Supprimer" />}
              </div>
            </li>
          ))}
        </ul>
        <section id="rubrique" className="card scroll-mt-24 max-lg:order-first" key={edit?.id ?? "new"}>
          <h2 className="mb-4 font-semibold text-navy">{edit ? "Modifier la rubrique" : "Ajouter une rubrique"}</h2>
          <Form action={saveSection} className="space-y-4" resetOnSuccess={!edit}>
            {edit && <input type="hidden" name="id" value={edit.id} />}
            <Field name="title" label="Nom" required placeholder="ex. Journal du lycée" defaultValue={edit?.title} />
            <Field name="intro" label="Présentation"><textarea id="f-intro" name="intro" rows={3} className="input" defaultValue={edit?.intro ?? ""} /></Field>
            <Field name="icon" label="Icône">
              <select id="f-icon" name="icon" className="input" defaultValue={edit?.icon ?? "etoile"}>{Object.entries(LIFE_ICONS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}</select>
            </Field>
            <Field name="audience" label="Qui voit cette rubrique">
              <div className="flex flex-wrap gap-x-4 gap-y-2">{publics.map(([k, l]) => (
                <label key={k} className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" name="audience" value={k} defaultChecked={edit ? edit.audience.includes(k) : true} className="h-4 w-4" /> {l}</label>
              ))}</div>
            </Field>
            {!edit && (
              <Field name="kind" label="Fonctionnement">
                <select id="f-kind" name="kind" className="input" defaultValue="activites">
                  <option value="activites">{adapt("Activités : les élèves s'inscrivent", active.school_type)}</option>
                  <option value="sortie">{isAdultSchool(active.school_type) ? "Voyages : les étudiants s'inscrivent" : "Sorties : un parent inscrit l'élève"}</option>
                  <option value="parrainage">Entraide : vous formez des binômes</option>
                </select>
              </Field>
            )}
            <div className="flex flex-wrap gap-2"><Submit>{edit ? "Enregistrer" : "Ajouter"}</Submit>{edit && <Link href="/admin/vie-ecole/rubriques" className="btn-secondary">Annuler</Link>}</div>
          </Form>
        </section>
      </div>
    </>
  );
}
