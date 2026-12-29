import Link from "next/link";
import { redirect } from "next/navigation";
import { KidSwitcher } from "./scolarite";
import { Badge, Empty, PageHeader } from "./ui";
import type { FamilyDoc } from "@/lib/dossiers";
import { familyContext, type FamilyRole } from "@/lib/family-data";
import { kidName } from "@/lib/family";
import { fmtDate } from "@/lib/format";
import { isAdultSchool } from "@/lib/terms";

/** Pièces demandées par l'école, vues par le responsable. L'école pointe, la famille consulte et écrit. */
export async function FamilyDocuments({ role, searchParams }: { role: FamilyRole; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { supabase, schoolId, kids, kid, base, active } = await familyContext(role, sp.enfant);
  if (role === "student" && !isAdultSchool(active.school_type)) redirect("/eleve");
  const title = "Documents à fournir";
  if (!kid) return (<><PageHeader title={title} /><Empty>Aucun dossier actif. Contactez le secrétariat.</Empty></>);
  const { data } = await supabase.rpc("my_documents").eq("school_id", schoolId).eq("student_id", kid.id);
  const docs = (data ?? []) as FamilyDoc[], missing = docs.filter((d) => d.status === "manquant"), got = docs.filter((d) => d.status === "recu");
  return (
    <>
      <PageHeader title={title} subtitle={`${kidName(kid)}${kid.className ? ` · ${kid.className}` : ""}`} />
      <KidSwitcher kids={kids} current={kid} path={`${base}/documents`} />
      {!docs.length ? <Empty>L&apos;établissement ne demande aucun document pour le moment.</Empty> : (
        <div className="grid gap-6 *:min-w-0 lg:grid-cols-2">
          <section className="card">
            <h2 className="font-semibold text-navy">Il manque ({missing.length})</h2>
            {!missing.length ? <p className="mt-3 text-sm text-emerald-700">Le dossier est complet. Merci !</p> : <>
              <ul className="mt-2 divide-y divide-slate-100 text-sm">
                {missing.map((d) => <li key={d.document_id} className="flex items-start justify-between gap-3 py-3"><span><strong className="text-navy">{d.label}</strong>{d.detail && <span className="block text-slate-600">{d.detail}</span>}</span>
                  <Badge tone="amber">{d.deadline ? `Avant le ${fmtDate(d.deadline)}` : "À remettre"}</Badge></li>)}
              </ul>
              <p className="mt-3 text-sm text-slate-600">Remettez ces documents à l&apos;administration. Déjà remis, ou une question ? <Link href={`${base}/messages/nouveau?eleve=${kid.id}`} className="link">Écrire à l&apos;école</Link></p>
            </>}
          </section>
          {got.length > 0 && <section className="card">
            <h2 className="font-semibold text-navy">Bien reçus ({got.length})</h2>
            <ul className="mt-2 divide-y divide-slate-100 text-sm">{got.map((d) => <li key={d.document_id} className="flex items-center justify-between gap-3 py-3"><span className="text-slate-700">{d.label}</span><Badge tone="green">Reçu le {fmtDate(d.recorded_at)}</Badge></li>)}</ul>
          </section>}
        </div>
      )}
    </>
  );
}
