import { adapt } from "@/lib/terms";
import Link from "next/link";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { ImportStudents } from "@/components/import-students";
import { requireRole } from "@/lib/auth";
import { ALL_STAFF, OFFICE } from "@/lib/staff";
import { fmtDate } from "@/lib/format";
import { classOptions, currentYear } from "@/lib/school";

export const metadata = { title: "Élèves" };
const PAGE = 50;

type SP = { q?: string; classe?: string; statut?: string; sexe?: string; page?: string; supprime?: string };
export default async function Students({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase, schoolId, active } = await requireRole("admin", ALL_STAFF);
  const t = (x: string) => adapt(x, active?.school_type);
  const canEdit = OFFICE.includes(active.staff_role!);
  const year = await currentYear(supabase, schoolId);
  const classes = await classOptions(supabase, schoolId, year?.id);
  const className = new Map(classes.map((c) => [c.id, c.name]));

  const page = Math.max(1, Number(sp.page ?? 1));
  const noYear = "00000000-0000-0000-0000-000000000000";
  // La base filtre par classe elle-même : aucune liste d'élèves à transmettre, quelle que soit la taille de l'école
  let q = supabase.from("students").select(`id, matricule, first_name, last_name, gender, birth_date, status, user_id, enrollments${sp.classe && sp.classe !== "aucune" ? "!inner" : ""}(class_id)`, { count: "exact" })
    .eq("school_id", schoolId).eq("status", sp.statut === "archive" ? "archive" : "actif")
    .eq("enrollments.academic_year_id", year?.id ?? noYear).eq("enrollments.status", "actif");
  if (sp.q) {
    const s = sp.q.replace(/[,()%]/g, " ").trim();
    q = q.or(`first_name.ilike.%${s}%,last_name.ilike.%${s}%,matricule.ilike.%${s}%`);
  }
  if (sp.sexe === "F" || sp.sexe === "M") q = q.eq("gender", sp.sexe);
  if (sp.classe === "aucune") q = q.is("enrollments", null);
  else if (sp.classe) q = q.eq("enrollments.class_id", sp.classe);
  const { data, count } = await q.order("last_name").order("first_name").order("id").range((page - 1) * PAGE, page * PAGE - 1);
  type Row = { id: string; matricule: string; first_name: string; last_name: string; gender: string | null; birth_date: string | null; user_id: string | null; enrollments: { class_id: string }[] };
  const rows = (data ?? []) as unknown as Row[];
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const qs = (p: number) => "?" + new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([k, v]) => v && k !== "supprime")), page: String(p) }).toString();
  const exportQs = new URLSearchParams(Object.fromEntries(Object.entries(sp).filter(([k, v]) => v && ["q", "classe", "statut", "sexe"].includes(k)))).toString();

  return (
    <>
      <PageHeader title={t("Élèves")} subtitle={t(`${count ?? 0} élève(s) · année ${year?.label ?? "—"}`)}
        actions={canEdit && <>
          <Link href="/admin/suivi" className="btn-secondary">{t("Élèves à suivre")}</Link>
          <Link href="/admin/documents" className="btn-secondary">Documents</Link>
          <a href={`/admin/eleves/export?${exportQs}`} className="btn-secondary">Exporter (Excel)</a>
          <Link href="/admin/eleves/nouveau" className="btn-primary">{t("+ Ajouter un élève")}</Link>
        </>} />
      {sp.supprime && <p className="mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Dossier supprimé.</p>}

      {canEdit && <details className="card mb-4">
        <summary className="cursor-pointer font-semibold text-navy">{t("Importer une liste d'élèves depuis Excel")}</summary>
        <ImportStudents />
      </details>}

      <form className="card mb-4 grid gap-3 sm:grid-cols-5" role="search">
        <input name="q" defaultValue={sp.q} placeholder="Nom, prénom ou matricule" className="input sm:col-span-2" />
        <select name="classe" defaultValue={sp.classe ?? ""} className="input">
          <option value="">Toutes les classes</option>
          <option value="aucune">Sans classe</option>
          {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select name="sexe" defaultValue={sp.sexe ?? ""} className="input">
          <option value="">Filles et garçons</option><option value="F">Filles</option><option value="M">Garçons</option>
        </select>
        <div className="flex gap-2">
          <select name="statut" defaultValue={sp.statut ?? ""} className="input">
            <option value="">Actifs</option><option value="archive">Archivés</option>
          </select>
          <button className="btn-primary">Filtrer</button>
        </div>
      </form>

      {!rows.length ? <Empty>{t("Aucun élève ne correspond à ces critères.")}</Empty> : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>Matricule</th><th>Nom</th><th>Prénom</th><th className="hidden sm:table-cell">Sexe</th><th className="hidden md:table-cell">Naissance</th><th>Classe</th><th className="hidden md:table-cell">Compte</th></tr></thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="hover:bg-sky-50">
                  <td className="font-mono text-xs">{s.matricule}</td>
                  <td><Link href={`/admin/eleves/${s.id}`} className="link">{s.last_name.toUpperCase()}</Link></td>
                  <td>{s.first_name}</td>
                  <td className="hidden sm:table-cell">{s.gender ?? "—"}</td>
                  <td className="hidden md:table-cell">{fmtDate(s.birth_date)}</td>
                  <td>{s.enrollments[0] ? className.get(s.enrollments[0].class_id) : <Badge tone="amber">Sans classe</Badge>}</td>
                  <td className="hidden md:table-cell">{s.user_id ? <Badge tone="green">Actif</Badge> : <Badge>Aucun</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? <Link className="link" href={qs(page - 1)}>← Précédent</Link> : <span />}
          <span className="text-slate-500">Page {page} / {pages}</span>
          {page < pages ? <Link className="link" href={qs(page + 1)}>Suivant →</Link> : <span />}
        </div>
      )}
    </>
  );
}
