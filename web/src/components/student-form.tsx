import { saveStudent } from "@/app/admin/actions";
import { Field, Form, Submit } from "./form";
import { etape } from "@/lib/etapes";

type S = Record<string, string | null>;
export function StudentForm({ student, classes, classId, adult }: { student?: S; classes?: { id: string; name: string }[]; classId?: string; adult?: boolean }) {
  const v = student ?? {};
  return (
    <Form action={saveStudent} className="space-y-4">
      {v.id && <input type="hidden" name="id" value={v.id} />}
      <div className="grid gap-4 sm:grid-cols-3">
        {v.id
          ? <Field name="matricule" label="Numéro (matricule)" required defaultValue={v.matricule} hint={`Le modifier change l'identifiant de connexion de ${adult ? "l'étudiant" : "l'élève et de ses parents/tuteurs"}.`} />
          : <Field name="matricule" label="Numéro (matricule)" placeholder="Attribué automatiquement" hint="Laissez vide, sauf si votre établissement a déjà ses propres numéros." />}
        <Field name="first_name" label="Prénom(s)" required defaultValue={v.first_name} />
        <Field name="last_name" label="Nom" required defaultValue={v.last_name} />
        <Field name="gender" label="Sexe">
          <select id="f-gender" name="gender" defaultValue={v.gender ?? ""} className="input">
            <option value="">—</option><option value="F">Féminin</option><option value="M">Masculin</option>
          </select>
        </Field>
        <Field name="birth_date" label="Date de naissance" type="date" defaultValue={v.birth_date} />
        <Field name="birth_place" label="Lieu de naissance" defaultValue={v.birth_place} />
        <Field name="address" label="Adresse" defaultValue={v.address} className="sm:col-span-2" />
        <Field name="phone" label="Téléphone" defaultValue={v.phone} placeholder="+221 …" />
        <Field name="email" label="E-mail (facultatif)" type="email" defaultValue={v.email} />
        <Field name="previous_school" label="Établissement précédent" defaultValue={v.previous_school} className="sm:col-span-2" />
        <Field name="medical_notes" label="Informations médicales (lues seulement par la direction, l'administration et la surveillance)" defaultValue={v.medical_notes} className="sm:col-span-3" />
        {classes && (
          <>
            <Field name="class_id" label="Classe (année en cours)"
              missing={etape("classes", classes, { note: "La classe est facultative ici : enregistrez d'abord la fiche, puis choisissez la classe dans son encadré « Scolarité »." })}>
              <select id="f-class_id" name="class_id" className="input" defaultValue={classId ?? ""}>
                <option value="">{classes.length ? "— Plus tard —" : "Aucune classe créée"}</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field name="kind" label="Type">
              <select id="f-kind" name="kind" className="input" defaultValue="inscription">
                <option value="inscription">Nouvelle inscription</option>
                <option value="reinscription">Réinscription</option>
                <option value="transfert">Transfert</option>
              </select>
            </Field>
          </>
        )}
      </div>
      <Submit>{v.id ? "Enregistrer les modifications" : "Créer l'élève"}</Submit>
    </Form>
  );
}
