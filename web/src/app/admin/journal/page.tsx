import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { describeLog } from "@/lib/audit";
import { fmtDateTime } from "@/lib/format";
import { isAdultSchool } from "@/lib/terms";

export const metadata = { title: "Journal d'activité" };
const PAGE = 50;

export default async function Journal({ searchParams }: { searchParams: Promise<{ type?: string; page?: string }> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? 1));
  const { supabase, schoolId, active } = await requireRole("admin");
  let q = supabase.from("audit_logs").select("*").eq("school_id", schoolId);
  if (sp.type) q = q.eq("entity", sp.type);
  // Une ligne de plus que la page suffit à savoir s'il y a une suite : compter tout le journal prendrait plusieurs secondes
  const { data: found } = await q.order("created_at", { ascending: false }).order("id", { ascending: false }).range((page - 1) * PAGE, page * PAGE);
  const data = (found ?? []).slice(0, PAGE), more = (found ?? []).length > PAGE;
  const actors = [...new Set(data.map((l) => l.actor_id).filter(Boolean))];
  const { data: profiles } = await supabase.from("profiles").select("id, full_name").in("id", actors.length ? actors : ["00000000-0000-0000-0000-000000000000"]);
  const who = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
  return (
    <>
      <PageHeader title="Journal d'activité" subtitle="Toutes les actions sensibles sont enregistrées et ne peuvent pas être effacées." />
      <form className="mb-4 flex gap-2">
        <select name="type" defaultValue={sp.type ?? ""} className="input max-w-60">
          <option value="">Tous les types</option><option value="students">Élèves</option><option value="teachers">Enseignants</option>
          {!isAdultSchool(active.school_type) && <option value="parents">Parents/Tuteurs</option>}<option value="classes">Classes</option><option value="class_subjects">Matières de classe</option>
          <option value="enrollments">Inscriptions</option><option value="memberships">Accès utilisateurs</option>
          <option value="support_access_grants">Accès support ÉcoleConnect</option>
        </select>
        <button className="btn-secondary">Filtrer</button>
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>Date</th><th>Action</th><th>Élément</th><th className="hidden md:table-cell">Champs modifiés</th><th>Par</th></tr></thead>
          <tbody>
            {data.map((l) => {
              const d = describeLog(l);
              return (
                <tr key={l.id}>
                  <td className="whitespace-nowrap text-xs">{fmtDateTime(l.created_at)}</td>
                  <td>{d.what}</td><td>{d.label}</td>
                  <td className="hidden text-xs text-slate-500 md:table-cell">{d.changes}</td>
                  <td className="text-xs">{l.actor_id ? who.get(l.actor_id) ?? "Utilisateur" : "Système / ÉcoleConnect"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex justify-between text-sm">
        {page > 1 ? <Link className="link" href={`?type=${sp.type ?? ""}&page=${page - 1}`}>← Plus récent</Link> : <span />}
        <span className="text-slate-500">Page {page}</span>
        {more ? <Link className="link" href={`?type=${sp.type ?? ""}&page=${page + 1}`}>Plus ancien →</Link> : <span />}
      </div>
    </>
  );
}
