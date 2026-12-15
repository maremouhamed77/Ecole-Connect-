import { Field } from "./form";

/** Choix Monsieur / Madame : on s'adresse aux adultes par leur civilité et leur nom de famille. */
export function CivilityField({ defaultValue, name = "civility", required = false }: { defaultValue?: string | null; name?: string; required?: boolean }) {
  return (
    <Field name={name} label="Civilité">
      <select id={`f-${name}`} name={name} className="input" defaultValue={defaultValue ?? ""} required={required}>
        <option value="">—</option><option value="M">Monsieur</option><option value="Mme">Madame</option>
      </select>
    </Field>
  );
}
