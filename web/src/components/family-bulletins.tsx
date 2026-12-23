import { FileDown } from "lucide-react";
import { KidSwitcher } from "./scolarite";
import { Badge, Empty, PageHeader } from "./ui";
import { BULLETIN_SELECT, note2, ordinal, type BulletinRow } from "@/lib/bulletin";
import { familyContext, type FamilyRole } from "@/lib/family-data";
import { fmtDate } from "@/lib/format";
import { avgTone, PERIOD_LABEL } from "@/lib/scolarite";
import { kidName } from "@/lib/family";

/** Bulletins publiés d'un élève, toutes années confondues. */
export async function FamilyBulletins({ role, searchParams }: { role: FamilyRole; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { supabase, kids, kid, base } = await familyContext(role, sp.enfant);
  if (!kid) return (<><PageHeader title="Bulletins" /><Empty>Aucun dossier actif. Contactez le secrétariat.</Empty></>);
  const { data } = await supabase.from("bulletins").select(BULLETIN_SELECT).eq("student_id", kid.id).not("published_at", "is", null).order("published_at", { ascending: false });
  const rows = ((data ?? []) as BulletinRow[]).filter((b) => b.data).sort((a, b) => b.data!.year.localeCompare(a.data!.year) || b.period - a.period);
  return (
    <>
      <PageHeader title="Bulletins" subtitle={`${kidName(kid)}${kid.className ? ` · ${kid.className}` : ""}`} />
      <KidSwitcher kids={kids} current={kid} path={`${base}/bulletins`} />
      {!rows.length ? <Empty>Aucun bulletin publié pour le moment. Il apparaîtra ici après le conseil de classe.</Empty> : (
        <div className="space-y-4">
          {rows.map((b, i) => {
            const d = b.data!;
            return (
              <details key={b.id} className="card" open={i === 0}>
                <summary className="cursor-pointer">
                  <span className="font-semibold text-navy">{PERIOD_LABEL(d.period_type, d.period)} · {d.year}</span>
                  <span className="ml-3 text-sm text-slate-500"><strong className={"text-base tabular-nums " + avgTone(d.general)}>{note2(d.general)}</strong>/20{d.rank ? ` · ${ordinal(d.rank)} sur ${d.ranked}` : ""}</span>
                </summary>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <a href={`/bulletins/pdf?id=${b.id}`} target="_blank" className="btn-primary"><FileDown size={16} aria-hidden /> Télécharger le PDF</a>
                  {b.mention && <Badge tone={/Avert|Blâme/.test(b.mention) ? "red" : "green"}>{b.mention}</Badge>}
                  <span className="text-xs text-slate-500">Publié le {fmtDate(b.published_at)} · {d.absences} absence(s), {d.lates} retard(s)</span>
                </div>
                {b.council_comment && <p className="mt-4 text-sm text-slate-700"><strong>Conseil de classe : </strong>{b.council_comment}</p>}
                {b.decision && <p className="mt-1 text-sm text-slate-700"><strong>Décision : </strong>{b.decision}</p>}
                <div className="mt-4 overflow-x-auto">
                  <table className="table">
                    <thead><tr><th>Matière</th><th className="text-right">Coef.</th><th className="text-right">Moyenne</th><th className="text-right">Classe</th><th>Appréciation</th></tr></thead>
                    <tbody>
                      {d.subjects.map((l) => (
                        <tr key={l.subject}>
                          <td className="font-medium text-navy">{l.subject}{l.teacher && <span className="block text-xs font-normal text-slate-500">{l.teacher}</span>}</td>
                          <td className="text-right tabular-nums">{String(Number(l.coef)).replace(".", ",")}</td>
                          <td className={"text-right font-semibold tabular-nums " + avgTone(Number(l.avg))}>{note2(l.avg)}</td>
                          <td className="text-right tabular-nums text-slate-500">{note2(l.class_avg)}</td>
                          <td className="min-w-48 text-slate-600">{l.comment ?? ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            );
          })}
        </div>
      )}
    </>
  );
}
