import { CivilityField } from "@/components/civility-field";
import Link from "next/link";
import { addRef, addStaff, addYear, setCurrentYear } from "@/app/admin/actions";
import { applyStructureTemplate, applySubjectsTemplate, finishOnboarding, goToStep, quickAddClass, quickAddTeacher, saveSchoolInfo } from "@/app/admin/onboarding-actions";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { ImportStudents } from "@/components/import-students";
import { Badge, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { etape } from "@/lib/etapes";
import { fmtDate } from "@/lib/format";
import { ONBOARDING_STEPS } from "@/lib/templates";
import { adapt } from "@/lib/terms";

export const metadata = { title: "Assistant de configuration" };

export default async function Wizard({ searchParams }: { searchParams: Promise<{ etape?: string }> }) {
  const sp = await searchParams;
  const { supabase, schoolId, active } = await requireRole("admin");
  const tr = (x: string) => adapt(x, active.school_type);
  const { data: school } = await supabase.from("schools").select("*").eq("id", schoolId).single();
  const reached = school.onboarding_done ? ONBOARDING_STEPS.length : school.onboarding_step;
  const step = Math.min(ONBOARDING_STEPS.length, Math.max(1, Number(sp.etape ?? reached)));
  const [{ data: years }, { data: levels }, { data: series }, { data: classes }, { data: subjects }, { data: teachers }, { count: students }, { count: staff }] = await Promise.all([
    supabase.from("academic_years").select("*").eq("school_id", schoolId).order("starts_on"),
    supabase.from("levels").select("*").eq("school_id", schoolId).order("sort_order"),
    supabase.from("series").select("*").eq("school_id", schoolId).order("code"),
    supabase.from("class_overview").select("*").eq("school_id", schoolId).eq("archived", false).order("sort_order").order("name"),
    supabase.from("subjects").select("*").eq("school_id", schoolId).eq("archived", false).order("name"),
    supabase.from("teachers").select("id, first_name, last_name, specialty, user_id").eq("school_id", schoolId).eq("status", "actif").order("last_name"),
    supabase.from("students").select("*", { count: "exact", head: true }).eq("school_id", schoolId).eq("status", "actif"),
    supabase.from("memberships").select("*", { count: "exact", head: true }).eq("school_id", schoolId).eq("role", "admin"),
  ]);
  const current = years?.find((y) => y.is_current);
  const checks = [
    !!school.name && !!school.city, !!school.logo_url, !!current, (levels?.length ?? 0) > 0, (classes?.length ?? 0) > 0,
    (subjects?.length ?? 0) > 0 && (classes ?? []).every((c) => c.subject_count > 0), (teachers?.length ?? 0) > 0,
    (students ?? 0) > 0, (staff ?? 0) > 0, school.onboarding_done,
  ];
  const pct = Math.round((checks.filter(Boolean).length / checks.length) * 100);

  return (
    <>
      <PageHeader title="Assistant de configuration" subtitle="Configurez votre établissement pas à pas. Vous pouvez vous arrêter et reprendre plus tard : votre progression est enregistrée." />
      <div className="card mb-6">
        <div className="flex items-center justify-between text-sm"><span className="font-semibold text-navy">Progression</span><span className="font-semibold">{pct} %</span></div>
        <div className="mt-2 h-3 rounded-full bg-sky-100"><div className="h-full rounded-full bg-gradient-to-r from-navy-600 to-sky transition-all" style={{ width: `${pct}%` }} /></div>
        <ol className="mt-4 grid grid-cols-2 gap-1.5 text-xs sm:grid-cols-5">
          {ONBOARDING_STEPS.map((s, i) => (
            <li key={s}>
              <Link href={`?etape=${i + 1}`} className={"flex items-center gap-1.5 rounded-lg px-2 py-1.5 " + (i + 1 === step ? "bg-navy text-white" : "hover:bg-slate-100")}>
                <span className={"flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold " + (checks[i] ? "bg-[#047857] text-white" : i + 1 === step ? "bg-white text-navy" : "bg-slate-200 text-slate-600")}>{checks[i] ? "✓" : i + 1}</span>
                <span className="truncate">{s}</span>
              </Link>
            </li>
          ))}
        </ol>
      </div>

      <section className="card">
        <p className="text-xs font-semibold tracking-widest text-navy-600 uppercase">Étape {step} sur {ONBOARDING_STEPS.length}</p>
        <h2 className="mt-1 mb-5 text-xl font-bold text-navy">{ONBOARDING_STEPS[step - 1]}</h2>

        {step === 1 && (
          <Form action={saveSchoolInfo} className="grid gap-4 sm:grid-cols-2">
            <Field name="name" label="Nom officiel" required defaultValue={school.name} className="sm:col-span-2" />
            <Field name="school_type" label="Type" hint="Enseignement supérieur et formation professionnelle : pas d'espace parent/tuteur.">
              <select id="f-school_type" name="school_type" defaultValue={school.school_type} className="input">
                <option value="college">Collège</option><option value="lycee">Lycée</option><option value="superieur">Enseignement supérieur</option><option value="formation_pro">Formation professionnelle</option><option value="autre">Autre</option>
              </select>
            </Field>
            <Field name="city" label="Ville" defaultValue={school.city} />
            <Field name="address" label="Adresse" defaultValue={school.address} className="sm:col-span-2" />
            <Field name="phone" label="Téléphone" defaultValue={school.phone} /><Field name="email" label="E-mail" type="email" defaultValue={school.email} />
            <div><Submit>Enregistrer</Submit></div>
          </Form>
        )}

        {step === 2 && (
          <div className="grid gap-6 sm:grid-cols-[1fr_200px]">
            <Form action={saveSchoolInfo} className="space-y-3">
              <input type="hidden" name="name" value={school.name} />
              <Field name="logo_url" label="Adresse (https) de votre logo" defaultValue={school.logo_url} hint="Ex. le logo publié sur votre site ou vos réseaux. Le téléversement direct de fichiers arrivera avec le stockage sécurisé des documents." />
              <Submit>Enregistrer</Submit>
            </Form>
            <div className="flex h-40 items-center justify-center rounded-xl bg-slate-50 ring-1 ring-slate-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {school.logo_url ? <img src={school.logo_url} alt="Logo" className="max-h-32 max-w-[180px] object-contain" /> : <span className="text-sm text-slate-400">Aperçu du logo</span>}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="grid gap-6 sm:grid-cols-2">
            <ul className="space-y-2 text-sm">
              {years?.map((y) => (
                <li key={y.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                  <span>{y.label} <span className="text-xs text-slate-400">({fmtDate(y.starts_on)} → {fmtDate(y.ends_on)})</span></span>
                  {y.is_current ? <Badge tone="green">en cours</Badge> : <ConfirmAction action={setCurrentYear} label="Définir en cours" className="btn-secondary btn-sm" hidden={{ id: y.id }} />}
                </li>
              ))}
            </ul>
            <Form action={addYear} className="grid grid-cols-2 gap-3" resetOnSuccess>
              <Field name="label" label="Ajouter une année" placeholder="2027-2028" className="col-span-2" />
              <Field name="starts_on" label="Début" type="date" /><Field name="ends_on" label="Fin" type="date" />
              <div><Submit className="btn-secondary">Ajouter</Submit></div>
            </Form>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-6">
            <div className="flex flex-wrap gap-3 rounded-xl bg-sky-50 p-4">
              <p className="w-full text-sm text-slate-600">Gagnez du temps avec un modèle du système sénégalais, puis ajustez :</p>
              <Form action={applyStructureTemplate}><input type="hidden" name="template" value="lycee" /><Submit className="btn-secondary btn-sm">Modèle lycée (2nde → Tle, séries L et S)</Submit></Form>
              <Form action={applyStructureTemplate}><input type="hidden" name="template" value="college" /><Submit className="btn-secondary btn-sm">Modèle collège (6e → 3e)</Submit></Form>
              <Form action={applyStructureTemplate}><input type="hidden" name="template" value="superieur" /><Submit className="btn-secondary btn-sm">Modèle supérieur (Licence 1 → Master 2)</Submit></Form>
              <Form action={applyStructureTemplate}><input type="hidden" name="template" value="formation_pro" /><Submit className="btn-secondary btn-sm">Modèle formation pro (1re → 3e année)</Submit></Form>
            </div>
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <h3 className="font-semibold">Niveaux</h3>
                <p className="mt-1 text-sm text-slate-600">{levels?.map((l) => l.name).join(", ") || "Aucun"}</p>
                <Form action={addRef} className="mt-3 flex items-end gap-2" resetOnSuccess>
                  <input type="hidden" name="kind" value="level" /><Field name="name" label="Ajouter" placeholder="Licence 1" /><Field name="sort_order" label="Ordre" type="number" className="w-20" />
                  <Submit className="btn-secondary btn-sm">+</Submit>
                </Form>
              </div>
              <div>
                <h3 className="font-semibold">Séries / filières</h3>
                <p className="mt-1 text-sm text-slate-600">{series?.map((s) => s.code).join(", ") || "Aucune"}</p>
                <Form action={addRef} className="mt-3 flex items-end gap-2" resetOnSuccess>
                  <input type="hidden" name="kind" value="series" /><Field name="code" label="Code" placeholder="G" className="w-20" /><Field name="name" label="Nom" placeholder="Gestion" />
                  <Submit className="btn-secondary btn-sm">+</Submit>
                </Form>
              </div>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-sm text-slate-600">{classes?.length ?? 0} classe(s) pour {current?.label ?? "l'année en cours"} :</p>
              <div className="flex flex-wrap gap-2">{classes?.map((c) => <Link key={c.id} href={`/admin/classes/${c.id}`} className="badge bg-sky-100 text-navy-600">{c.name}</Link>)}</div>
            </div>
            <Form action={quickAddClass} className="grid grid-cols-2 gap-3" resetOnSuccess>
              <Field name="name" label="Nom de la classe" required placeholder="Tle S2 A" className="col-span-2" />
              <Field name="level_id" label="Niveau" required missing={etape("niveaux", levels)}>
                <select id="f-level_id" name="level_id" className="input" defaultValue=""><option value="">{levels?.length ? "—" : "Aucun niveau créé"}</option>{levels?.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
              </Field>
              <Field name="series_id" label="Série">
                <select id="f-series_id" name="series_id" className="input" defaultValue=""><option value="">Aucune</option>{series?.map((s) => <option key={s.id} value={s.id}>{s.code}</option>)}</select>
              </Field>
              <Field name="room" label="Salle" /><Field name="capacity" label="Effectif max." type="number" />
              <div><Submit>Ajouter la classe</Submit></div>
            </Form>
          </div>
        )}

        {step === 6 && (
          <div className="space-y-5">
            <div className="rounded-xl bg-sky-50 p-4 text-sm">
              <p className="text-slate-600">Ajoutez les matières standard et appliquez des coefficients indicatifs (selon la série) aux classes qui n&apos;en ont pas encore.</p>
              <Form action={applySubjectsTemplate} className="mt-3"><Submit className="btn-secondary btn-sm">Appliquer le modèle de matières et coefficients</Submit></Form>
            </div>
            <p className="text-sm"><strong>{subjects?.length ?? 0}</strong> matière(s) : {subjects?.map((s) => s.name).join(", ")}. <Link className="link" href="/admin/matieres">Gérer les matières</Link></p>
            <ul className="grid gap-2 sm:grid-cols-3">
              {classes?.map((c) => (
                <li key={c.id}><Link href={`/admin/classes/${c.id}`} className="flex justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm hover:bg-sky-50">
                  {c.name} {c.subject_count ? <span className="text-emerald-700">{c.subject_count} matières ✓</span> : <span className="text-amber-700">à configurer</span>}</Link></li>
              ))}
            </ul>
            <p className="text-xs text-slate-500">Les coefficients et l&apos;enseignant de chaque matière se modifient dans la fiche de chaque classe.</p>
          </div>
        )}

        {step === 7 && (
          <div className="grid gap-6 lg:grid-cols-2">
            <ul className="space-y-1 text-sm">
              {teachers?.map((t) => <li key={t.id}><Link className="link" href={`/admin/enseignants/${t.id}`}>{t.last_name.toUpperCase()} {t.first_name}</Link> <span className="text-slate-500">{t.specialty}</span></li>)}
              {!teachers?.length && <li className="text-slate-500">Aucun enseignant.</li>}
            </ul>
            <Form action={quickAddTeacher} className="grid grid-cols-2 gap-3" resetOnSuccess>
              <Field name="first_name" label="Prénom" required /><Field name="last_name" label="Nom" required />
              <Field name="specialty" label="Spécialité" /><Field name="phone" label="Téléphone" />
              <Field name="email" label="E-mail" type="email" className="col-span-2" />
              <div><Submit>Ajouter</Submit></div>
            </Form>
          </div>
        )}

        {step === 8 && (<div><p className="text-sm">{students ?? 0} {tr("élève(s) actif(s) enregistré(s).")}</p><ImportStudents /></div>)}

        {step === 9 && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="font-semibold">Équipe administrative ({staff ?? 0})</h3>
              <Form action={addStaff} className="mt-3 space-y-3" resetOnSuccess>
                <CivilityField /><Field name="full_name" label="Prénom et nom" required /><Field name="email" label="E-mail" type="email" required />
                <Field name="staff_title" label="Fonction" required>
                  <select id="f-staff_title" name="staff_title" className="input" defaultValue=""><option value="">—</option>{["Censeur", "Surveillant général", "Secrétariat", "Intendance", "Comptabilité"].map((t) => <option key={t}>{t}</option>)}</select>
                </Field>
                <Submit className="btn-secondary">Créer l&apos;accès</Submit>
              </Form>
            </div>
            <div className="rounded-xl bg-sky-50 p-4 text-sm">
              <h3 className="font-semibold text-navy">{tr("Enseignants, élèves et parents/tuteurs")}</h3>
              <p className="mt-2 text-slate-600">Générez les identifiants classe par classe et imprimez la fiche à distribuer.</p>
              <Link href="/admin/acces" className="btn-primary btn-sm mt-3">{tr("Générer les accès élèves et parents/tuteurs")}</Link>
              <p className="mt-3 text-slate-600">Les comptes enseignants se créent depuis chaque <Link className="link" href="/admin/enseignants">fiche enseignant</Link>.</p>
            </div>
          </div>
        )}

        {step === 10 && (
          <div>
            <ul className="space-y-2 text-sm">
              {ONBOARDING_STEPS.slice(0, 9).map((s, i) => (
                <li key={s} className="flex items-center gap-2">{checks[i] ? <span className="text-emerald-700">✓</span> : <span className="text-amber-700">○</span>}
                  <Link href={`?etape=${i + 1}`} className={checks[i] ? "" : "link"}>{s}</Link>{!checks[i] && <span className="text-xs text-slate-400">(à compléter, facultatif pour démarrer)</span>}</li>
              ))}
            </ul>
            {school.onboarding_done ? <p className="mt-6 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800">Configuration terminée. Vous pouvez revenir ici à tout moment.</p> : (
              <form action={finishOnboarding} className="mt-6"><button className="btn-accent">Terminer la configuration et accéder au tableau de bord</button></form>
            )}
          </div>
        )}

        {step < 10 && (
          <form action={goToStep} className="mt-6 flex justify-between border-t border-slate-100 pt-4">
            {step > 1 ? <Link href={`?etape=${step - 1}`} className="btn-secondary">← Précédent</Link> : <span />}
            <input type="hidden" name="step" value={step + 1} />
            <button className="btn-primary">{step === 9 ? "Finalisation →" : "Étape suivante →"}</button>
          </form>
        )}
      </section>
    </>
  );
}
