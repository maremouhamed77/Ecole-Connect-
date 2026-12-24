import { cookies } from "next/headers";
import { ThemeChoice } from "@/components/theme";
import { THEME_COOKIE, themeOf } from "@/lib/theme";
import { addRef, addYear, deleteRef, setCurrentYear, setLevelCycle, updateSchool } from "@/app/admin/actions";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { Badge, PageHeader } from "@/components/ui";
import { BrandEditor } from "@/components/brand-editor";
import { requireRole } from "@/lib/auth";
import { fmtDate, fmtXof } from "@/lib/format";
import { CYCLES } from "@/lib/identifiants";
import { adapt, isAdultSchool } from "@/lib/terms";

export const metadata = { title: "Paramètres de l'établissement" };

export default async function Settings() {
  const { supabase, schoolId, active } = await requireRole("admin");
  const adult = isAdultSchool(active.school_type);
  const tr = (x: string) => adapt(x, active.school_type);
  const [{ data: s }, { data: years }, { data: levels }, { data: series }] = await Promise.all([
    supabase.from("schools").select("*, plans(name, monthly_price_xof)").eq("id", schoolId).single(),
    supabase.from("academic_years").select("*").eq("school_id", schoolId).order("starts_on", { ascending: false }),
    supabase.from("levels").select("*").eq("school_id", schoolId).order("sort_order"),
    supabase.from("series").select("*").eq("school_id", schoolId).order("code"),
  ]);
  const { data: logo } = await supabase.from("school_logos").select("updated_at").eq("school_id", schoolId).maybeSingle();
  return (
    <>
      <PageHeader title="Paramètres de l'établissement" />
      <div className="grid gap-6 xl:grid-cols-3">
        <section className="card xl:col-span-2">
          <h2 className="mb-4 font-semibold text-navy">Identité et règles d&apos;évaluation</h2>
          <Form action={updateSchool} className="grid gap-4 sm:grid-cols-2">
            <Field name="name" label="Nom de l'établissement" required defaultValue={s.name} className="sm:col-span-2" />
            <Field name="school_type" label="Type" hint="Enseignement supérieur et formation professionnelle : pas d'espace parent/tuteur.">
              <select id="f-school_type" name="school_type" defaultValue={s.school_type} className="input">
                <option value="college">Collège</option><option value="lycee">Lycée</option><option value="superieur">Enseignement supérieur</option>
                <option value="formation_pro">Formation professionnelle</option><option value="autre">Autre</option>
              </select>
            </Field>
            <Field name="logo_url" label="Logo (adresse https de l'image)" defaultValue={s.logo_url} />
            <Field name="address" label="Adresse" defaultValue={s.address} /><Field name="city" label="Ville" defaultValue={s.city} />
            <Field name="phone" label="Téléphone" defaultValue={s.phone} /><Field name="email" label="E-mail" type="email" defaultValue={s.email} />
            <Field name="grading_scale" label="Barème des notes">
              <select id="f-grading_scale" name="grading_scale" defaultValue={String(Number(s.grading_scale))} className="input">
                <option value="20">Sur 20</option><option value="10">Sur 10</option><option value="100">Sur 100</option>
              </select>
            </Field>
            <Field name="period_type" label="Découpage de l'année">
              <select id="f-period_type" name="period_type" defaultValue={s.period_type} className="input">
                <option value="semestre">Semestres</option><option value="trimestre">Trimestres</option>
              </select>
            </Field>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" name="use_ranking" defaultChecked={s.use_ranking} className="h-4 w-4 accent-navy" /> Afficher le rang des élèves sur les bulletins
            </label>
            <div><Submit>Enregistrer</Submit></div>
          </Form>
        </section>
        <div className="space-y-6">
        <section className="card" id="affichage"><ThemeChoice initial={themeOf((await cookies()).get(THEME_COOKIE)?.value)} /></section>
        <section className="card">
          <h2 className="font-semibold text-navy">Abonnement ÉcoleConnect</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Statut</dt><dd><Badge tone={s.status === "actif" ? "green" : s.status === "essai" ? "amber" : "red"}>{s.status}</Badge></dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Formule</dt><dd>{s.plans?.name ?? "—"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Tarif</dt><dd>{s.plans ? fmtXof(s.plans.monthly_price_xof) + " / mois" : "—"}</dd></div>
            {s.status === "essai" && <div className="flex justify-between"><dt className="text-slate-500">Fin d&apos;essai</dt><dd>{fmtDate(s.trial_ends_on)}</dd></div>}
            <div className="flex justify-between"><dt className="text-slate-500">Fin d&apos;abonnement</dt><dd>{fmtDate(s.subscription_ends_on)}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-slate-400">Géré par ÉcoleConnect. Code établissement : {s.code}</p>
        </section>
        </div>
      </div>

      <section className="card mt-6" id="identite">
        <h2 className="font-semibold text-navy">Identité visuelle</h2>
        <p className="mb-4 text-sm text-slate-500">{tr("Logo et couleurs de votre établissement, appliqués aux espaces administration, enseignants, parents/tuteurs et élèves.")}</p>
        <BrandEditor primary={s.brand_primary} secondary={s.brand_secondary} schoolName={s.name}
          logoSrc={logo ? `/logo/${schoolId}?v=${Math.floor(new Date(logo.updated_at).getTime() / 1000)}` : null} />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="card">
          <h2 className="font-semibold text-navy">Années scolaires</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {years?.map((y) => (
              <li key={y.id} className="flex items-center justify-between gap-2">
                <span>{y.label} <span className="text-xs text-slate-400">({fmtDate(y.starts_on)} → {fmtDate(y.ends_on)})</span></span>
                {y.is_current ? <Badge tone="green">en cours</Badge> : <ConfirmAction action={setCurrentYear} label="Définir en cours" confirmLabel="Confirmer" className="btn-secondary btn-sm" hidden={{ id: y.id }} />}
              </li>
            ))}
          </ul>
          <Form action={addYear} className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4" resetOnSuccess>
            <Field name="label" label="Libellé" placeholder="2027-2028" className="col-span-2" />
            <Field name="starts_on" label="Début" type="date" /><Field name="ends_on" label="Fin" type="date" />
            <div><Submit className="btn-secondary btn-sm">Ajouter</Submit></div>
          </Form>
        </section>
        <section className="card">
          <h2 className="font-semibold text-navy">Niveaux</h2>
          {adult && <p className="mt-1 text-xs text-slate-500">Le cycle donne la lettre de l&apos;identifiant des étudiants (ETU-L, ETU-M…). Il est reconnu d&apos;après le nom du niveau, corrigez-le si besoin.</p>}
          <ul className="mt-3 space-y-1 text-sm">
            {levels?.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-3">{l.sort_order}. {l.name}
                {adult && (
                  <Form action={setLevelCycle} className="order-last mb-2 flex w-full items-center gap-1">
                    <input type="hidden" name="id" value={l.id} />
                    <select name="cycle" aria-label={`Cycle de ${l.name}`} defaultValue={l.cycle ?? "L"} className="input min-w-0 flex-1 py-1 text-xs">
                      {Object.entries(CYCLES).map(([k, v]) => <option key={k} value={k}>{k} : {v}</option>)}
                    </select>
                    <Submit className="btn-secondary btn-sm">OK</Submit>
                  </Form>
                )}
                <ConfirmAction action={deleteRef} label="Supprimer" hidden={{ id: l.id, kind: "level" }} />
              </li>
            ))}
          </ul>
          <Form action={addRef} className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4" resetOnSuccess>
            <input type="hidden" name="kind" value="level" />
            <Field name="name" label="Nom" placeholder="ex. Licence 1" className="col-span-2" /><Field name="sort_order" label="Ordre" type="number" />
            <div><Submit className="btn-secondary btn-sm">Ajouter</Submit></div>
          </Form>
        </section>
        <section className="card">
          <h2 className="font-semibold text-navy">Séries / filières</h2>
          <ul className="mt-3 space-y-1 text-sm">
            {series?.map((x) => (
              <li key={x.id} className="flex items-center justify-between"><span><strong>{x.code}</strong> — {x.name}</span>
                <ConfirmAction action={deleteRef} label="Supprimer" hidden={{ id: x.id, kind: "series" }} />
              </li>
            ))}
          </ul>
          <Form action={addRef} className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4" resetOnSuccess>
            <input type="hidden" name="kind" value="series" />
            <Field name="code" label="Code" placeholder="S3" /><Field name="name" label="Nom" placeholder="Scientifique S3" className="col-span-2" />
            <div><Submit className="btn-secondary btn-sm">Ajouter</Submit></div>
          </Form>
        </section>
      </div>
    </>
  );
}
