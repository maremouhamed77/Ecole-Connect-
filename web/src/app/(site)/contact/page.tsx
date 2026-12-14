import { submitLead } from "@/app/(site)/actions";
import { Field, Form, Submit } from "@/components/form";
import Link from "next/link";
import { ArrowRight, MousePointerClick } from "lucide-react";
import { publicPlans } from "@/lib/plans";

export const metadata = { title: "Contact et démonstration" };
const TYPES = { contact: "Une question", inscription: "Inscrire mon établissement", devis: "Demander un devis", demo: "Une présentation avec l'équipe" } as const;

export default async function Contact({ searchParams }: { searchParams: Promise<{ type?: string; formule?: string }> }) {
  const sp = await searchParams;
  const type = (sp.type && sp.type in TYPES ? sp.type : "contact") as keyof typeof TYPES;
  const plans = await publicPlans();
  return (
    <div className="bg-ink text-white">
      <section className="relative overflow-hidden pt-16 pb-10 sm:pt-20">
        <div aria-hidden className="pointer-events-none absolute -top-40 left-1/3 h-[28rem] w-[28rem] rounded-full bg-crimson/20 blur-[120px]" />
        <div className="relative mx-auto max-w-4xl px-5 text-center">
          <p className="text-xs font-bold tracking-[.25em] text-crimson uppercase">Contact</p>
          <h1 className="mt-4 text-4xl font-extrabold tracking-tight uppercase sm:text-6xl">Parlons de votre école</h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-white/70">Pas besoin d&apos;écrire pour voir ÉcoleConnect : la démonstration s&apos;ouvre en un clic, sans compte.</p>
          <Link href="/demo" className="mt-8 inline-flex items-center gap-3 rounded-full bg-crimson py-2 pr-2 pl-7 font-bold shadow-xl shadow-crimson/30 transition hover:brightness-110">
            <MousePointerClick className="size-5" /> Entrer dans la démo
            <span className="grid size-10 place-items-center rounded-full bg-ink"><ArrowRight className="size-5" /></span>
          </Link>
          <p className="mt-10 text-sm font-semibold tracking-widest text-white/45 uppercase">ou écrivez à l&apos;équipe</p>
        </div>
      </section>
      <section className="app-dark pb-24">
        <div className="relative mx-auto grid max-w-6xl grid-cols-1 gap-8 px-5 lg:grid-cols-[1fr_320px]">
          <div className="min-w-0 rounded-3xl bg-[#0E1A38] p-6 ring-1 ring-white/10 sm:p-8">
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
                <textarea id="f-message" name="message" rows={4} className="input" placeholder="Vos besoins, vos questions…" />
              </Field>
              <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
              <Field name="consent" label="" className="sm:col-span-2">
                <label className="flex items-start gap-2 text-sm text-slate-600">
                  <input type="checkbox" name="consent" className="mt-1 accent-navy" />
                  J&apos;accepte que ces informations soient utilisées par ÉcoleConnect pour traiter ma demande et me recontacter.
                </label>
              </Field>
              <div className="sm:col-span-2"><Submit className="btn w-full rounded-full bg-[#E11D2E] py-3.5 text-base text-white hover:brightness-110">Envoyer à l&apos;équipe</Submit></div>
            </Form>
          </div>
          <aside className="space-y-4">
            <div className="rounded-3xl bg-white/5 p-6 text-white ring-1 ring-white/10">
              <p className="font-semibold">Ce qui se passe ensuite</p>
              <ol className="mt-4 space-y-3 text-sm text-white/75">
                <li>1. L&apos;équipe ÉcoleConnect reçoit votre message.</li>
                <li>2. Elle vous répond par téléphone ou e-mail.</li>
                <li>3. Pour inscrire votre école : votre espace est créé, avec une période d&apos;essai.</li>
                <li>4. Un assistant vous guide pour tout configurer.</li>
              </ol>
            </div>
            <div className="rounded-3xl p-6 text-sm text-white/60 ring-1 ring-white/10">
              Vos données ne sont utilisées que pour répondre à votre demande, conformément à la loi n° 2008-12.
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
