import Link from "next/link";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { requireSuperAdmin } from "@/lib/auth";

// Vue en lecture seule pendant un accès support valide (sinon RLS ne renvoie rien)
export default async function SupportView({ params }: { params: Promise<{ school: string }> }) {
  const { school } = await params;
  const { supabase } = await requireSuperAdmin();
  const [{ data: s }, { data: classes }, { data: students }] = await Promise.all([
    supabase.from("schools").select("name").eq("id", school).single(),
    supabase.from("class_overview").select("id, name, student_count, subject_count").eq("school_id", school).order("sort_order"),
    supabase.from("students").select("id, matricule, first_name, last_name, status").eq("school_id", school).order("last_name").limit(200),
  ]);
  return (
    <>
      <Link href="/super-admin/acces-support" className="link text-sm">← Accès support</Link>
      <PageHeader title={`Support : ${s?.name ?? ""}`} actions={<Badge tone="amber">lecture seule · tracé</Badge>} />
      {!students?.length && !classes?.length ? <Empty>Aucun accès valide pour cet établissement (ou accès expiré).</Empty> : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="card"><h2 className="font-semibold text-navy">Classes</h2>
            <ul className="mt-2 text-sm">{classes?.map((c) => <li key={c.id}>{c.name} — {c.student_count} élèves, {c.subject_count} matières</li>)}</ul></section>
          <section className="card"><h2 className="font-semibold text-navy">Élèves (200 premiers)</h2>
            <ul className="mt-2 max-h-96 overflow-y-auto text-sm">{students?.map((x) => <li key={x.id}>{x.matricule} — {x.last_name.toUpperCase()} {x.first_name}</li>)}</ul></section>
        </div>
      )}
    </>
  );
}
