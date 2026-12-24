import { isKnownRelation, RELATIONS } from "@/lib/parente";
import { Field } from "./form";

/** Lien de parenté, obligatoire. « Autre » fait apparaître un champ libre (sans JavaScript : :has). */
export function RelationField({ id, value }: { id: string; value?: string | null }) {
  const known = isKnownRelation(value), custom = known && !RELATIONS.includes(value);
  return (
    <div className="group space-y-3">
      <Field id={id} name="relationship" label="Lien de parenté" required>
        <select id={id} name="relationship" className="input" defaultValue={custom ? "autre" : known ? value : ""}>
          <option value="">— Choisir —</option>
          {RELATIONS.map((r) => <option key={r} value={r}>{r}</option>)}
          <option value="autre">autre (à préciser)</option>
        </select>
      </Field>
      <Field id={id + "-autre"} name="relationship_other" label="Précisez" className="hidden group-has-[option[value=autre]:checked]:block" placeholder="ex. cousine, parrain" defaultValue={custom ? value : ""} />
    </div>
  );
}
