import { submitLead } from "@/app/(site)/actions";
import { Field, Form, Submit } from "@/components/form";
import { PageHero } from "@/components/site";
import { publicPlans } from "@/lib/plans";

export const metadata = { title: "Contact et démonstration" };
const TYPES = { demo: "Demander une démonstration", inscription: "Inscrire mon établissement", devis: "Demander un devis", contact: "Autre question" } as const;

export default async function Contact({ searchParams }: { searchParams: Promise<{ type?: string; formule?: string }> }) {
  const sp = await searchParams;
  const type = (sp.type && sp.type in TYPES ? sp.type : "demo") as keyof typeof TYPES;
  const plans = await publicPlans();
  return (
    <>
      <PageHero eyebrow="Contact" title={<>Parlons de <span className="text-gradient">votre établissement</span></>}
        subtitle="Votre demande arrive directement à l'équipe ÉcoleConnect, qui vous recontacte pour la suite." />
      <section className="-mt-12 pb-24">
        <div className="relative mx-auto grid max-w-6xl gap-8 px-5 lg:grid-cols-[1fr_320px]">
          <div className="rounded-3xl bg-white p-6 shadow-xl ring-1 ring-slate-200 sm:p-8">
            <Form action={submitLead} className="grid gap-4 sm:grid-cols-2" resetOnSuccess>
              <Field name="kind" label="Votre demande" className="sm:col-span-2">
                <select id="f-kind" name="kind" defaultValue={type} className="input">
                  {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <Field name="school_name" label="Nom de l'établissement" required className="sm:col-span-2" />
              <Field name="contact_name" label="Nom du responsable" required />
              <Field name="contact_role" label="Fonction" placeholder="Proviseur, directeur…" />
              <Field name="phone" label="Téléphone" required placeholder="+221 77 123 45 67" />
              <Field name="email" label="Adresse e-mail" type="email" required />
              <Field name="student_count" label="Nombre approximatif d'élèves" type="number" />
              <Field name="school_type" label="Type d'établissement">
                <select id="f-school_type" name="school_type" className="input" defaultValue="lycee">
                  <option value="college">Collège</option><option value="lycee">Lycée</option><option value="superieur">Enseignement supérieur</option>
                  <option value="formation_pro">Formation professionnelle</option><option value="autre">Autre</option>
                </select>
              </Field>
              <Field name="city" label="Ville" defaultValue="Dakar" />
              <Field name="plan_code" label="Formule envisagée">
                <select id="f-plan_code" name="plan_code" className="input" defaultValue={sp.formule ?? ""}>
                  <option value="">Je ne sais pas encore</option>
                  {plans.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
                </select>
              </Field>
              <Field name="message" label="Message" className="sm:col-span-2">
                <textarea id="f-message" name="message" rows={4} className="input" placeholder="Vos besoins, vos questions, vos disponibilités pour une démonstration…" />
              </Field>
              <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
              <Field name="consent" label="" className="sm:col-span-2">
                <label className="flex items-start gap-2 text-sm text-slate-600">
                  <input type="checkbox" name="consent" className="mt-1 accent-navy" />
                  J&apos;accepte que ces informations soient utilisées par ÉcoleConnect pour traiter ma demande et me recontacter.
                </label>
              </Field>
              <div className="sm:col-span-2"><Submit className="btn w-full rounded-full bg-electric hover:bg-[#1D4ED8] py-3.5 text-base text-white">Envoyer ma demande</Submit></div>
            </Form>
          </div>
          <aside className="space-y-4">
            <div className="rounded-3xl bg-night p-6 text-white">
              <p className="font-semibold">Ce qui se passe ensuite</p>
              <ol className="mt-4 space-y-3 text-sm text-white/75">
                <li>1. L&apos;équipe ÉcoleConnect reçoit votre demande.</li>
                <li>2. Nous vous appelons pour fixer une démonstration.</li>
                <li>3. Votre espace est créé, avec une période d&apos;essai.</li>
                <li>4. Un assistant vous guide pour tout configurer.</li>
              </ol>
            </div>
            <div className="rounded-3xl p-6 ring-1 ring-slate-200 text-sm text-slate-600">
              Vos données ne sont utilisées que pour répondre à votre demande, conformément à la loi n° 2008-12.
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
