import { saveTeacher } from "@/app/admin/actions";
import { Field, Form, Submit } from "./form";

export function TeacherForm({ t }: { t?: Record<string, string | null> }) {
  const v = t ?? {};
  return (
    <Form action={saveTeacher} className="space-y-4">
      {v.id && <input type="hidden" name="id" value={v.id} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field name="first_name" label="Prénom(s)" required defaultValue={v.first_name} />
        <Field name="last_name" label="Nom" required defaultValue={v.last_name} />
        <Field name="matricule" label="Matricule" defaultValue={v.matricule} />
        <Field name="gender" label="Sexe">
          <select id="f-gender" name="gender" defaultValue={v.gender ?? ""} className="input">
            <option value="">—</option><option value="F">Féminin</option><option value="M">Masculin</option>
          </select>
        </Field>
        <Field name="specialty" label="Spécialité" defaultValue={v.specialty} placeholder="ex. Mathématiques" />
        <Field name="hired_on" label="Date d'arrivée" type="date" defaultValue={v.hired_on} />
        <Field name="phone" label="Téléphone" defaultValue={v.phone} placeholder="+221 …" />
        <Field name="email" label="E-mail" type="email" defaultValue={v.email} className="sm:col-span-2" />
      </div>
      <Submit>{v.id ? "Enregistrer" : "Créer l'enseignant"}</Submit>
    </Form>
  );
}
