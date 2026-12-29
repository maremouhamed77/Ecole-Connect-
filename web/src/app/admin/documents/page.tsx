import Link from "next/link";
import { saveSignatory } from "@/app/actions/administration";
import { DocButtons } from "@/components/doc-buttons";
import { Field, Form, Submit } from "@/components/form";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { DOC_KINDS } from "@/lib/documents";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { classOptions, currentYear } from "@/lib/school";
import { adapt } from "@/lib/terms";

export const metadata = { title: "Documents en un clic" };

type St = { id: string; first_name: string; last_name: string; matricule: string; birth_date: string | null; birth_place: string | null };
export default async function Documents({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, schoolId, active } = await requireRole("admin");
  const t = (x: string) => adapt(x, active.school_type);
  const year = await currentYear(supabase, schoolId);
  const classes = await classOptions(supabase, schoolId, year?.id);
  if (!year || !classes.length) return (<><PageHeader title="Documents en un clic" /><Empty>Créez d&apos;abord l&apos;année scolaire et vos classes. <Link href="/admin/classes" className="link">Préparer mon établissement</Link></Empty></>);
  const q = (sp.q ?? "").replace(/[,()%]/g, " ").trim(), classId = classes.some((c) => c.id === sp.classe) ? sp.classe! : classes[0].id;
  const number = (sp.numero ?? "").trim().toUpperCase().slice(0, 30);

  let sq = supabase.from("students").select("id, first_name, last_name, matricule, birth_date, birth_place, enrollments!inner(class_id, academic_year_id, status)")
    .eq("school_id", schoolId).eq("status", "actif").eq("enrollments.academic_year_id", year.id).eq("enrollments.status", "actif");
  sq = q ? sq.or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,matricule.ilike.%${q}%`) : sq.eq("enrollments.class_id", classId);
  let dq = supabase.from("issued_documents").select("id, batch_id, number, kind, data, issued_at, issued_name").eq("school_id", schoolId);
  if (number) dq = dq.eq("number", number);
  const [{ data: st }, { data: docs }, { data: school }] = await Promise.all([
    sq.order("last_name").order("first_name").limit(200), dq.order("issued_at", { ascending: false }).order("number", { ascending: false }).limit(15),
    supabase.from("schools").select("signatory_name, signatory_title").eq("id", schoolId).single(),
  ]);
  const students = (st ?? []) as unknown as St[], name = classes.find((c) => c.id === classId)?.name;

  return (
    <>
      <PageHeader title="Documents en un clic" subtitle={t(`Certificat de scolarité, attestation d'inscription et carte d'élève, déjà remplis pour ${year.label}. Il ne reste qu'à signer et tamponner.`)} />
      <form method="get" className="mb-5 flex flex-wrap items-end gap-3">
        <div><label htmlFor="classe" className="label">Classe</label>
          <select id="classe" name="classe" defaultValue={classId} className="input">{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div className="min-w-52 flex-1"><label htmlFor="q" className="label">{t("Ou chercher un élève dans toute l'école")}</label><input id="q" name="q" defaultValue={sp.q} className="input" placeholder="Nom, prénom ou matricule" /></div>
        <button className="btn-primary">Afficher</button>
      </form>

      {!students.length ? <Empty>{t(q ? "Aucun élève inscrit cette année ne correspond." : "Aucun élève dans cette classe.")}</Empty> : (
        <section className="card p-0">
          {!q && students.length > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
              <h2 className="font-semibold text-navy">Toute la classe {name} ({students.length})</h2><DocButtons students={students.map((s) => s.id)} />
            </div>
          )}
          <ul className="divide-y divide-slate-100">
            {students.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <span><Link href={`/admin/eleves/${s.id}`} className="link">{s.last_name.toUpperCase()} {s.first_name}</Link> <span className="text-slate-500">N° {s.matricule}</span>
                  {(!s.birth_date || !s.birth_place) && <span className="ml-2"><Badge tone="amber">{!s.birth_date ? "Date de naissance manquante" : "Lieu de naissance manquant"}</Badge></span>}</span>
                <DocButtons students={[s.id]} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="card lg:col-span-2" id="registre">
          <h2 className="font-semibold text-navy">Registre des documents remis</h2>
          <p className="mt-1 text-sm text-slate-600">Chaque document porte un numéro. Si on vous présente un papier, cherchez son numéro ici pour savoir s&apos;il vient bien de l&apos;école.</p>
          <form method="get" action="#registre" className="mt-3 flex flex-wrap gap-2">
            <input type="hidden" name="classe" value={classId} />
            <input name="numero" aria-label="Numéro du document" defaultValue={number} placeholder={`ex. CS-${new Date().getFullYear()}-00012`} className="input max-w-60" /><button className="btn-secondary">Vérifier</button>
          </form>
          {!docs?.length ? <p className="mt-4 text-sm text-slate-500">{number ? `Aucun document n° ${number} au registre : il n'a pas été édité ici.` : "Aucun document pour le moment."}</p> : (
            <ul className="mt-3 divide-y divide-slate-100 text-sm">
              {docs.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span><a href={`/documents/${d.batch_id}?n=${d.number}`} target="_blank" className="link">{d.number}</a> · {t(DOC_KINDS[d.kind].title)} · {d.data.last_name.toUpperCase()} {d.data.first_name}, {d.data.class}</span>
                  <span className="text-xs text-slate-500">{fmtDateTime(d.issued_at)}{d.issued_name ? ` · ${d.issued_name}` : ""}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card">
          <h2 className="font-semibold text-navy">Qui signe ?</h2>
          <Form action={saveSignatory} className="mt-3 space-y-3">
            <Field name="signatory_name" label="Nom" defaultValue={school?.signatory_name} placeholder="ex. Mme Fatou Sall" />
            <Field name="signatory_title" label="Fonction" defaultValue={school?.signatory_title} placeholder="ex. Proviseur" />
            <Submit>Enregistrer</Submit>
          </Form>
          <p className="mt-3 text-xs text-slate-500">Logo, adresse et ville viennent de vos <Link href="/admin/parametres" className="link">paramètres</Link>. La carte garde un cadre pour coller la photo. Année en cours jusqu&apos;au {fmtDate((year as unknown as { ends_on: string }).ends_on)}.</p>
        </section>
      </div>
    </>
  );
}
