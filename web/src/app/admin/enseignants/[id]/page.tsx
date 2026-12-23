import Link from "next/link";
import { notFound } from "next/navigation";
import { setTeacherStatus } from "@/app/admin/actions";
import { staffLogin } from "@/lib/accounts";
import { AccountBox } from "@/components/account-box";
import { ConfirmAction } from "@/components/form";
import { History } from "@/components/history";
import { TeacherForm } from "@/components/teacher-form";
import { Badge, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";

export default async function TeacherPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, schoolId } = await requireRole("admin");
  const { data: t } = await supabase.from("teachers").select("*").eq("id", id).eq("school_id", schoolId).maybeSingle();
  if (!t) notFound();
  const { data: contract } = await supabase.from("teacher_contracts").select("kind, hourly_rate_xof").eq("teacher_id", id).maybeSingle();
  const { data: cs } = await supabase.from("class_subjects").select("id, coefficient, weekly_hours, class_id, subject_id, classes(name), subjects(name, code)").eq("teacher_id", id);
  return (
    <>
      <Link href="/admin/enseignants" className="link text-sm">← Enseignants</Link>
      <PageHeader title={`${t.first_name} ${t.last_name.toUpperCase()}`} subtitle={t.specialty ?? undefined}
        actions={t.status === "archive" ? <Badge tone="red">Archivé</Badge> : <Badge tone="green">Actif</Badge>} />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <section className="card"><h2 className="mb-4 font-semibold text-navy">Informations professionnelles</h2><TeacherForm t={t} contract={contract} /></section>
          <section className="card">
            <h2 className="font-semibold text-navy">Classes et matières affectées</h2>
            <p className="mt-1 text-sm text-slate-500">Les affectations se gèrent depuis la fiche de chaque classe.</p>
            <table className="table mt-3">
              <thead><tr><th>Classe</th><th>Matière</th><th>Coef.</th><th>H/sem.</th></tr></thead>
              <tbody>
                {(cs ?? []).map((c) => (
                  <tr key={c.id}>
                    <td><Link className="link" href={`/admin/classes/${c.class_id}`}>{(c.classes as unknown as { name: string }).name}</Link></td>
                    <td><Link className="link" href={`/admin/matieres/${c.subject_id}`}>{(c.subjects as unknown as { name: string }).name}</Link> <span className="font-mono text-xs text-slate-500">{(c.subjects as unknown as { code: string }).code}</span></td><td>{c.coefficient}</td><td>{c.weekly_hours ?? "—"}</td>
                  </tr>
                ))}
                {!cs?.length && <tr><td colSpan={4} className="text-slate-500">Aucune affectation.</td></tr>}
              </tbody>
            </table>
          </section>
        </div>
        <div className="space-y-6">
          {contract?.kind === "vacataire" && (
            <section className="card space-y-3">
              <h2 className="font-semibold text-navy">Heures de vacation</h2>
              <p className="text-sm text-slate-600">Heures prévues et faites, puis l&apos;état du mois pour la paie.</p>
              <Link href={`/admin/heures/${id}`} className="btn-primary">Voir ses heures</Link>
            </section>
          )}
          <AccountBox kind="teacher" id={id} userId={t.user_id} login={t.user_id && await staffLogin(supabase, schoolId, t.user_id, "teacher")} />
          <section className="card space-y-2">
            <h2 className="font-semibold text-navy">Statut</h2>
            {t.status === "actif"
              ? <ConfirmAction action={setTeacherStatus} label="Archiver (départ)" hidden={{ id, status: "archive" }} />
              : <ConfirmAction action={setTeacherStatus} label="Réactiver" className="btn-secondary btn-sm" hidden={{ id, status: "actif" }} />}
            <p className="text-xs text-slate-400">L&apos;archivage désactive aussi l&apos;accès de l&apos;enseignant.</p>
          </section>
          <History supabase={supabase} entityId={id} />
        </div>
      </div>
    </>
  );
}
