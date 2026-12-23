import { submitWork } from "@/app/actions/distance";
import { SectionTitle, WORK_SELECT, WorkCard } from "@/components/distance";
import { Form, Submit } from "@/components/form";
import { Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { fmtShort, workStatus, type WorkRow } from "@/lib/distance";
import { familyKids, kidName } from "@/lib/family";

export const metadata = { title: "Travail à distance" };

type Sub = { id: string; assignment_id: string; body: string | null; link_url: string | null; submitted_at: string; feedback: string | null };

export default async function StudentRemoteWork() {
  const { supabase, schoolId, user } = await requireRole("student");
  const [me] = await familyKids(supabase, schoolId, { userId: user.id });
  if (!me) return <Empty>Votre dossier n&apos;est pas encore relié à votre compte.</Empty>;
  if (!me.classId) return <Empty>Vous n&apos;êtes inscrit(e) dans aucune classe cette année.</Empty>;
  const { data } = await supabase.from("assignments").select(WORK_SELECT).eq("class_id", me.classId).order("created_at", { ascending: false }).limit(100);
  const rows = (data ?? []) as unknown as WorkRow[];
  const { data: subs } = await supabase.from("submissions").select("id, assignment_id, body, link_url, submitted_at, feedback").eq("student_id", me.id);
  const mine = new Map(((subs ?? []) as Sub[]).map((s) => [s.assignment_id, s]));
  const devoirs = rows.filter((r) => r.kind === "devoir")
    .sort((a, b) => Number(!!mine.get(a.id)) - Number(!!mine.get(b.id)) || (a.due_at ?? "").localeCompare(b.due_at ?? ""));
  const ressources = rows.filter((r) => r.kind === "ressource");
  return (
    <>
      <PageHeader title="Travail à distance" subtitle={`${kidName(me)} · classe ${me.className} · devoirs à rendre en ligne et ressources de vos enseignants`} />
      <SectionTitle count={devoirs.length}>Devoirs</SectionTitle>
      {!devoirs.length ? <Empty>Aucun devoir pour le moment.</Empty> : (
        <ul className="space-y-3">
          {devoirs.map((w) => {
            const s = mine.get(w.id);
            const status = workStatus(w.due_at, s);
            return (
              <WorkCard key={w.id} w={w} status={status} extra={
                <div className="mt-4 border-t border-slate-100 pt-4">
                  {s?.feedback && (
                    <div className="mb-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
                      <strong>Appréciation de l&apos;enseignant :</strong> {s.feedback}
                    </div>
                  )}
                  {s?.feedback ? (
                    <p className="text-sm text-slate-600">Copie de {kidName(me)}, rendue le {fmtShort(s.submitted_at)} : {s.body ?? s.link_url}</p>
                  ) : (
                    <Form action={submitWork} className="grid gap-3">
                      <input type="hidden" name="assignment_id" value={w.id} />
                      <p className="w-fit rounded-lg bg-slate-50 px-3 py-1.5 text-sm font-semibold text-navy ring-1 ring-slate-200">Copie de {kidName(me)}</p>
                      <div>
                        <label htmlFor={`b-${w.id}`} className="label">Ma réponse</label>
                        <textarea id={`b-${w.id}`} name="body" rows={4} className="input" defaultValue={s?.body ?? ""} placeholder="Écrivez votre réponse ici…" />
                      </div>
                      <div>
                        <label htmlFor={`l-${w.id}`} className="label">Ou un lien vers mon travail (Google Drive, photo partagée…)</label>
                        <input id={`l-${w.id}`} name="link_url" className="input" defaultValue={s?.link_url ?? ""} placeholder="https://…" />
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <Submit>{s ? "Mettre à jour mon travail" : "Rendre mon travail"}</Submit>
                        {s && <span className="text-xs text-slate-500">Rendu le {fmtShort(s.submitted_at)} · modifiable jusqu&apos;à la correction</span>}
                      </div>
                    </Form>
                  )}
                </div>
              } />
            );
          })}
        </ul>
      )}
      <SectionTitle count={ressources.length}>Ressources de cours</SectionTitle>
      {!ressources.length ? <Empty>Aucune ressource pour le moment.</Empty> : (
        <ul className="space-y-3">{ressources.map((w) => <WorkCard key={w.id} w={w} />)}</ul>
      )}
    </>
  );
}
