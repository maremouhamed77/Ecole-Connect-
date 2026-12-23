import { CivilityField } from "./civility-field";
import { Field } from "./form";
import { STAFF_ROLES, type StaffRole } from "@/lib/staff";

const TITLES = ["Proviseur", "Directeur", "Directrice", "Censeur", "Surveillant général", "Secrétariat", "Intendance", "Comptabilité"];

export function AccessSelect({ id, value = "" }: { id: string; value?: StaffRole | "" }) {
  return (
    <select id={id} name="staff_role" className="input" defaultValue={value} aria-label="Accès">
      {!value && <option value="">— Choisir —</option>}{STAFF_ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
    </select>
  );
}

/** Champs communs à l'ajout d'un membre de l'équipe (page Équipe et assistant de configuration). */
export function StaffFields() {
  return (
    <>
      <CivilityField /><Field name="full_name" label="Prénom et nom" required />
      <Field name="email" label="E-mail de contact" type="email" required hint="Pour le mot de passe oublié. La connexion se fait avec l'identifiant créé." />
      <Field name="staff_title" label="Fonction" required>
        <select id="f-staff_title" name="staff_title" className="input" defaultValue="">
          <option value="">— Choisir —</option>{TITLES.map((t) => <option key={t}>{t}</option>)}
        </select>
      </Field>
      <Field name="staff_role" label="Accès" required><AccessSelect id="f-staff_role" /></Field>
    </>
  );
}
