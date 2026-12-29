import Link from "next/link";
import { Badge, Empty, PageHeader, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { canOpen, FEES_STAFF } from "@/lib/staff";
import { fmtXof } from "@/lib/format";
import { late, loadBalances } from "@/lib/finances";
import { classOptions, currentYear } from "@/lib/school";

export const metadata = { title: "Finances" };
const PAGE = 50;

export default async function Finances({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, schoolId, active } = await requireRole("admin", FEES_STAFF);
  const year = await currentYear(supabase, schoolId);
  if (!year) return (<><PageHeader title="Finances" /><Empty>Définissez d&apos;abord l&apos;année scolaire en cours. {canOpen("/admin/classes", active.staff_role!) && <Link href="/admin/classes" className="link">Préparer mon établissement</Link>}</Empty></>);
  const [balances, classes, { count: fees }] = await Promise.all([
    loadBalances(supabase, schoolId), classOptions(supabase, schoolId, year.id),
    supabase.from("fee_items").select("id", { count: "exact", head: true }).eq("school_id", schoolId).eq("academic_year_id", year.id),
  ]);
  const names = new Map<string, { first_name: string; last_name: string; matricule: string }>();
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase.from("students").select("id, first_name, last_name, matricule").eq("school_id", schoolId).order("id").range(from, from + 999);
    for (const s of data ?? []) names.set(s.id, s);
    if ((data ?? []).length < 1000) break;
  }
  const sum = (f: (b: (typeof balances)[number]) => number) => balances.reduce((t, b) => t + f(b), 0);
  const nbLate = balances.filter((b) => late(b) > 0).length;
  const q = (sp.q ?? "").trim().toLowerCase();
  const onlyLate = sp.retard === "1";
  const rows = balances.filter((b) => names.has(b.student_id)).map((b) => ({ ...b, ...names.get(b.student_id)! }))
    .filter((r) => (!sp.classe || r.class_id === sp.classe) && (!onlyLate || late(r) > 0) && (!q || `${r.first_name} ${r.last_name} ${r.first_name} ${r.matricule}`.toLowerCase().includes(q)))
    .sort((a, b) => (onlyLate ? late(b) - late(a) : 0) || a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE)), page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const qs = (over: Record<string, string>) => "?" + new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), ...(sp.classe ? { classe: sp.classe } : {}), ...(onlyLate ? { retard: "1" } : {}), ...over });

  return (
    <>
      <PageHeader title="Finances" subtitle={`Frais de scolarité ${year.label}`}
        actions={<>{nbLate > 0 && <Link href="/admin/impayes" className="btn-primary">Relancer les impayés</Link>}<Link href="/admin/finances/frais" className={nbLate ? "btn-secondary" : "btn-primary"}>Frais et échéances</Link><a download href="/admin/finances/export" className="btn-secondary">Exporter (Excel)</a></>} />
      {!fees && <p className="mb-5 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">Aucun frais défini pour cette année. <Link href="/admin/finances/frais" className="link">Ajouter l&apos;inscription et les mensualités</Link></p>}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Encaissé cette année" value={fmtXof(sum((b) => b.paid))} hint={`sur ${fmtXof(sum((b) => b.total))} attendus dans l'année`} />
        <Stat label="En retard à ce jour" value={fmtXof(sum(late))} tone="accent" />
        <Stat label="Élèves en retard" value={nbLate} href="?retard=1" hint="Voir la liste" />
      </div>
      <form method="get" className="mb-5 flex flex-wrap items-end gap-3">
        <div className="min-w-52 flex-1"><label htmlFor="q" className="label">Rechercher</label><input id="q" name="q" defaultValue={sp.q} className="input" placeholder="Nom, prénom ou matricule" /></div>
        <div><label htmlFor="classe" className="label">Classe</label>
          <select id="classe" name="classe" defaultValue={sp.classe ?? ""} className="input"><option value="">Toutes</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <label className="flex items-center gap-2 pb-2.5 text-sm"><input type="checkbox" name="retard" value="1" defaultChecked={onlyLate} className="h-4 w-4" /> En retard</label>
        <button className="btn-secondary">Afficher</button>
      </form>
      {!rows.length ? <Empty>Aucun élève ne correspond.</Empty> : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>Élève</th><th>Classe</th><th className="text-right">Payé</th><th className="text-right">Reste sur l&apos;année</th><th className="text-right">En retard</th></tr></thead>
            <tbody>
              {rows.slice((page - 1) * PAGE, page * PAGE).map((r) => (
                <tr key={r.student_id}>
                  <td><Link href={`/admin/finances/${r.student_id}`} className="link">{r.last_name.toUpperCase()} {r.first_name}</Link></td>
                  <td>{r.class_name}</td>
                  <td className="text-right whitespace-nowrap tabular-nums">{fmtXof(r.paid)}</td>
                  <td className="text-right whitespace-nowrap tabular-nums">{r.total - r.paid < 0 ? `Avance ${fmtXof(r.paid - r.total)}` : fmtXof(r.total - r.paid)}</td>
                  <td className="text-right whitespace-nowrap tabular-nums">{late(r) ? <Badge tone="red">{fmtXof(late(r))}</Badge> : <Badge tone="green">À jour</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? <Link className="btn-secondary btn-sm" href={qs({ page: String(page - 1) })}>Précédent</Link> : <span />}
          <span className="text-slate-500">Page {page} sur {pages}</span>
          {page < pages ? <Link className="btn-secondary btn-sm" href={qs({ page: String(page + 1) })}>Suivant</Link> : <span />}
        </nav>
      )}
    </>
  );
}
