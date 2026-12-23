import Link from "next/link";
import { saveClass } from "@/app/admin/actions";
import { Field, Form, Submit } from "@/components/form";
import { SetupStructure } from "@/components/setup-structure";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "Classes" };

export default async function Classes({ searchParams }: { searchParams: Promise<{ annee?: string; archives?: string }> }) {
  const sp = await searchParams;
  const { supabase, schoolId, active } = await requireRole("admin");
  const [{ data: years }, { data: levels }, { data: series }] = await Promise.all([
    supabase.from("academic_years").select("*").eq("school_id", schoolId).order("starts_on", { ascending: false }),
    supabase.from("levels").select("*").eq("school_id", schoolId).order("sort_order"),
    supabase.from("series").select("*").eq("school_id", schoolId).order("code"),
  ]);
  const hasYear = !!years?.some((y) => y.is_current), hasLevels = !!levels?.length;
  const yearId = sp.annee ?? years?.find((y) => y.is_current)?.id ?? years?.[0]?.id;
  const { data: classes } = yearId
    ? await supabase.from("class_overview").select("*").eq("school_id", schoolId).eq("academic_year_id", yearId)
        .eq("archived", sp.archives === "1").order("sort_order").order("name")
    : { data: [] };

  return (
    <>
      <PageHeader title="Classes" subtitle="Niveaux, séries, effectifs et matières de chaque classe." />
      {!hasYear || !hasLevels ? <SetupStructure hasYear={hasYear} hasLevels={hasLevels} schoolType={active.school_type} /> : (
        <details className="card mb-4" open={!classes?.length && sp.archives !== "1"}>
          <summary className="cursor-pointer font-semibold text-navy">+ Créer une classe</summary>
          <Form action={saveClass} className="mt-4 grid gap-3 sm:grid-cols-3">
            <Field name="name" label="Nom de la classe" required placeholder="ex. Tle S2 B" />
            <Field name="academic_year_id" label="Année scolaire" required>
              <select id="f-academic_year_id" name="academic_year_id" className="input" defaultValue={yearId}>
                {years?.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}
              </select>
            </Field>
            <Field name="level_id" label="Niveau" required>
              <select id="f-level_id" name="level_id" className="input" defaultValue="">
                <option value="">— Choisir —</option>{levels?.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </Field>
            <Field name="series_id" label="Série">
              <select id="f-series_id" name="series_id" className="input" defaultValue="">
                <option value="">Aucune</option>{series?.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
              </select>
            </Field>
            <Field name="room" label="Salle" />
            <Field name="capacity" label="Effectif maximum" type="number" />
            <div><Submit>Créer la classe</Submit></div>
          </Form>
        </details>
      )}
      {!!years?.length && <form className="mb-4 flex flex-wrap gap-3">
        <select name="annee" defaultValue={yearId} className="input max-w-48">
          {years.map((y) => <option key={y.id} value={y.id}>{y.label}{y.is_current ? " (en cours)" : ""}</option>)}
        </select>
        <select name="archives" defaultValue={sp.archives ?? ""} className="input max-w-48"><option value="">Classes actives</option><option value="1">Archivées</option></select>
        <button className="btn-secondary">Afficher</button>
      </form>}
      {!classes?.length ? !!years?.length && <Empty>{sp.archives === "1" ? "Aucune classe archivée pour cette année." : "Aucune classe pour cette année."}</Empty> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {classes.map((c) => (
            <Link key={c.id} href={`/admin/classes/${c.id}`} className="card transition hover:ring-navy-600">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-lg font-bold text-navy">{c.name}</p>
                  <p className="text-sm text-slate-500">{c.level_name}{c.series_code ? ` · série ${c.series_code}` : ""}{c.room ? ` · ${c.room}` : ""}</p>
                </div>
                {c.subject_count === 0 && <Badge tone="amber">sans matière</Badge>}
              </div>
              <p className="mt-4 text-sm"><span className="text-2xl font-bold text-navy-600">{c.student_count}</span> élève(s){c.capacity ? ` / ${c.capacity}` : ""} · {c.subject_count} matière(s)</p>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
