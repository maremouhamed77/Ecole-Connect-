import Link from "next/link";
import { fillBeta, handleFeedback } from "@/app/actions/beta";
import { createSchool } from "@/app/super-admin/actions";
import { Field, Form, Submit } from "@/components/form";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth";
import { fmtDate, fmtDateTime } from "@/lib/format";

export const metadata = { title: "Version bêta" };
const KIND = { probleme: ["Problème", "red"], idee: ["Manque", "amber"], bien: ["Ça plaît", "green"] } as const;
type Feedback = { id: string; school_id: string; profile: string; page: string | null; kind: keyof typeof KIND; message: string; handled_at: string | null; created_at: string };

export default async function Beta({ searchParams }: { searchParams: Promise<{ tout?: string }> }) {
  const all = !!(await searchParams).tout;
  const { supabase } = await requireSuperAdmin();
  let q = supabase.from("beta_feedback").select("*").order("created_at", { ascending: false }).limit(300);
  if (!all) q = q.is("handled_at", null);
  const [{ data: schools }, { data: stats }, { data: fb }] = await Promise.all([
    supabase.from("schools").select("id, name, code, trial_ends_on").eq("beta", true).order("name"),
    supabase.rpc("platform_school_stats"), q,
  ]);
  const feedback = (fb ?? []) as Feedback[];
  const students = new Map(((stats ?? []) as { school_id: string; students: number }[]).map((x) => [x.school_id, x.students]));
  const nameOf = new Map((schools ?? []).map((s) => [s.id, s.name]));
  return (
    <>
      <PageHeader title="Version bêta" subtitle="Des écoles d'essai remplies d'élèves fictifs, et les avis des personnes qui les essaient." />
      <div className="grid gap-6 *:min-w-0 lg:grid-cols-5">
        <section className="card lg:col-span-2">
          <h2 className="font-semibold text-navy">Créer une école d&apos;essai</h2>
          <p className="mt-1 mb-3 text-sm text-slate-600">Quatre classes, 60 élèves, 8 enseignants, notes, absences et frais : tout est fictif et prêt à essayer pendant 90 jours.</p>
          <Form action={createSchool} className="space-y-3" resetOnSuccess>
            <input type="hidden" name="beta" value="1" />
            <Field name="name" label="Nom" required placeholder="ex. Lycée … (essai)" />
            <div className="grid grid-cols-2 gap-3">
              <Field name="code" label="Code" required placeholder="ex. ESSAI-1" />
              <Field name="school_type" label="Type">
                <select id="f-school_type" name="school_type" className="input" defaultValue="lycee">
                  <option value="lycee">Lycée</option><option value="college">Collège</option><option value="superieur">Supérieur</option><option value="formation_pro">Formation pro.</option>
                </select>
              </Field>
            </div>
            <Field name="admin_name" label="Chef d'établissement" required />
            <div className="grid grid-cols-2 gap-3">
              <Field name="admin_email" label="E-mail" type="email" required />
              <Field name="admin_title" label="Fonction">
                <select id="f-admin_title" name="admin_title" className="input"><option>Proviseur</option><option>Principal</option><option>Directeur</option><option>Directrice</option></select>
              </Field>
            </div>
            <Submit>Créer l&apos;école d&apos;essai</Submit>
          </Form>
        </section>
        <div className="space-y-6 lg:col-span-3">
          <section className="card">
            <h2 className="font-semibold text-navy">Écoles d&apos;essai</h2>
            {!schools?.length ? <div className="mt-3"><Empty>Aucune école d&apos;essai pour le moment.</Empty></div> : (
              <ul className="mt-2 divide-y divide-slate-100 text-sm">
                {schools.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span><Link href={`/super-admin/etablissements/${s.id}`} className="link">{s.name}</Link>
                      <span className="text-slate-500"> · {s.code} · {students.get(s.id) ?? 0} élèves fictifs · jusqu&apos;au {fmtDate(s.trial_ends_on)}</span></span>
                    {!students.get(s.id) && <Form action={fillBeta}><input type="hidden" name="id" value={s.id} /><Submit className="btn-secondary btn-sm">Remplir</Submit></Form>}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-slate-500">Quand l&apos;école démarre pour de vrai, créez-lui un établissement neuf dans Établissements : rien de fictif ne s&apos;y mélange.</p>
          </section>
          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-navy">Avis {all ? "reçus" : "à lire"} ({feedback.length})</h2>
              <Link href={all ? "/super-admin/beta" : "?tout=1"} className="link text-sm">{all ? "Voir seulement les avis à lire" : "Voir aussi les avis traités"}</Link>
            </div>
            {!feedback.length ? <Empty>Aucun avis à lire.</Empty> : (
              <ul className="space-y-3">
                {feedback.map((x) => (
                  <li key={x.id} className="card">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-slate-500">{nameOf.get(x.school_id) ?? "École"} · {x.profile} · {fmtDateTime(x.created_at)}{x.page && <> · page <code>{x.page}</code></>}</p>
                      <Badge tone={KIND[x.kind][1]}>{KIND[x.kind][0]}</Badge>
                    </div>
                    <p className="mt-2 text-sm whitespace-pre-line">{x.message}</p>
                    <Form action={handleFeedback} className="mt-3">
                      <input type="hidden" name="id" value={x.id} />{x.handled_at && <input type="hidden" name="undo" value="1" />}
                      <Submit className="btn-secondary btn-sm">{x.handled_at ? "Remettre à lire" : "Marquer comme traité"}</Submit>
                    </Form>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
