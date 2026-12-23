import { setupStructure } from "@/app/admin/onboarding-actions";
import { Field, Form, Submit } from "@/components/form";
import { schoolYear, TEMPLATE_LABEL, isTemplate } from "@/lib/templates";

/** École neuve : année scolaire et niveaux en un clic, là où ils manquent. */
export function SetupStructure({ hasYear, hasLevels, schoolType }: { hasYear: boolean; hasLevels: boolean; schoolType?: string | null }) {
  const missing = [!hasYear && `l'année scolaire ${schoolYear().label}`, !hasLevels && "vos niveaux"].filter(Boolean).join(" et ");
  return (
    <section className="card mb-4">
      <h2 className="font-semibold text-navy">Préparez votre établissement</h2>
      <p className="mt-1 text-sm text-slate-500">Avant de créer vos classes, il faut {missing}. Tout reste modifiable dans les paramètres.</p>
      <Form action={setupStructure} className="mt-4 flex flex-wrap items-end gap-3">
        {!hasLevels && (
          <Field name="template" label="Niveaux à créer" required className="w-full sm:w-96">
            <select id="f-template" name="template" className="input" defaultValue={isTemplate(schoolType) ? schoolType : ""}>
              <option value="">— Choisir —</option>
              {Object.entries(TEMPLATE_LABEL).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </Field>
        )}
        <Submit>{hasLevels ? "Créer l'année scolaire" : hasYear ? "Créer les niveaux" : "Créer l'année et les niveaux"}</Submit>
      </Form>
    </section>
  );
}
