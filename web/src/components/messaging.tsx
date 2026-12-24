import Link from "next/link";
import { notFound } from "next/navigation";
import { closeReport, reportConversation, sendMessage, startConversation } from "@/app/actions/messages";
import { AutoRefresh } from "./auto-refresh";
import { Field, Form, Submit } from "./form";
import { Badge, Empty, PageHeader } from "./ui";
import { requireRole } from "@/lib/auth";
import { familyKids } from "@/lib/family";
import { fmtShort } from "@/lib/distance";
import { draft, type SubjectRow } from "@/lib/conseils";
import { SPACE, type Conversation, type Message, type Recipient, type Report, type Space } from "@/lib/messages";
import type { Alert } from "@/lib/suivi";
import { adapt, isAdultSchool } from "@/lib/terms";

async function context(space: Space) {
  const ctx = await requireRole(SPACE[space].role);
  return { ...ctx, ...SPACE[space] };
}

const SUBTITLE: Record<Space, string> = {
  parent: "Vos échanges avec l'administration de l'établissement.",
  eleve: "Vos échanges avec l'administration et vos enseignants.",
  enseignant: "Vos échanges avec l'administration, vos collègues et vos élèves.",
  admin: "Vos échanges avec les parents/tuteurs, les élèves et les enseignants.",
};
/** Les espaces qui choisissent entre écrire à un élève (ou à ses parents) et écrire au personnel. */
const picksStudent = (space: Space) => space === "admin" || space === "enseignant";

// ------------------------------------------------------------------ Liste
export async function ConversationList({ space }: { space: Space }) {
  const { supabase, schoolId, side, base, active } = await context(space);
  const tr = (x: string) => adapt(x, active.school_type);
  const [{ data }, { data: rep }] = await Promise.all([
    supabase.rpc("my_conversations", { p_school: schoolId, p_side: side }),
    space === "admin" ? supabase.rpc("reported_conversations", { p_school: schoolId }) : Promise.resolve({ data: [] }),
  ]);
  const reports = (rep ?? []) as Report[];
  const rows = (data ?? []) as Conversation[];
  return (
    <>
      <AutoRefresh seconds={60} />
      <PageHeader title="Messages" subtitle={space === "admin" && isAdultSchool(active.school_type) ? "Vos échanges avec les étudiants et les enseignants." : tr(SUBTITLE[space])}
        actions={<Link href={`${base}/nouveau`} className="btn-primary">Nouveau message</Link>} />
      {reports.length > 0 && (
        <section className="mb-6" aria-labelledby="signalements">
          <h2 id="signalements" className="mb-1 text-lg font-bold text-navy">Conversations signalées</h2>
          <p className="mb-3 text-sm text-slate-600">{tr("Un élève ou un enseignant vous demande de lire leur conversation.")}</p>
          <ul className="space-y-2">
            {reports.map((x) => (
              <li key={x.id + x.reporter_role}>
                <Link href={`${base}/${x.id}`} className="card flex items-start justify-between gap-4 transition hover:ring-navy-600">
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2"><strong className="text-navy">{x.student_name} et {x.teacher_name}</strong><Badge tone="red">{x.reporter_role === "eleve" ? tr("Signalée par l'élève") : "Signalée par l'enseignant"}</Badge></span>
                    <span className="block truncate text-sm text-slate-700">{x.subject}</span>
                    {x.reason && <span className="block text-sm break-words text-slate-600">« {x.reason} »</span>}
                  </span>
                  <span className="shrink-0 text-xs text-slate-500">{fmtShort(x.reported_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!rows.length ? <Empty>Aucune conversation pour le moment.</Empty> : (
        <ul className="space-y-2">
          {rows.map((c) => (
            <li key={c.id}>
              <Link href={`${base}/${c.id}`} className="card flex items-start justify-between gap-4 transition hover:ring-navy-600">
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2"><strong className="text-navy">{c.other_name}</strong>{Number(c.unread) > 0 && <Badge tone="red">{c.unread} non lu(s)</Badge>}</span>
                  <span className={"block truncate text-sm " + (Number(c.unread) ? "font-semibold text-navy" : "text-slate-700")}>{c.subject}</span>
                  <span className="block truncate text-sm text-slate-500">{c.excerpt}</span>
                  {side !== "famille" && c.student_name && <span className="block text-xs text-slate-500">{tr("Élève")} : {c.student_name}</span>}
                </span>
                <span className="shrink-0 text-xs text-slate-500">{fmtShort(c.last_message_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// ------------------------------------------------------------------ Conversation
export async function ConversationView({ space, params }: { space: Space; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, schoolId, side, base, user, active } = await context(space);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: ok } = await supabase.rpc("in_conversation", { p_conv: id, p_side: side });
  if (!ok) {
    if (space === "admin" && (await supabase.rpc("in_conversation", { p_conv: id, p_side: "signalement" })).data) return <ReportedView id={id} />;
    notFound();
  }
  const [{ data: list }, { data: msgs }, { data: conv }, { data: mine }] = await Promise.all([
    supabase.rpc("my_conversations", { p_school: schoolId, p_side: side }).eq("id", id).maybeSingle(),
    supabase.from("messages").select("id, sender_id, sender_side, sender_name, body, created_at").eq("conversation_id", id).order("created_at", { ascending: false }).limit(200),
    supabase.from("conversations").select("from_role, recipient").eq("id", id).maybeSingle(),
    supabase.from("conversation_reports").select("id").eq("conversation_id", id).eq("reported_by", user.id).is("handled_at", null).limit(1),
    supabase.rpc("mark_conversation_read", { p_conv: id, p_side: side }),
  ]);
  const c = list as Conversation | null;
  const messages = ((msgs ?? []) as Message[]).reverse();
  const canReport = conv?.from_role === "eleve" && conv.recipient === "enseignant"; // enseignant et élève seulement
  return (
    <>
      <AutoRefresh seconds={30} />
      <Link href={base} className="link text-sm">← Messages</Link>
      <PageHeader title={c?.subject ?? "Conversation"} subtitle={c ? c.other_name + (c.student_name ? ` · au sujet de ${c.student_name}` : "") : undefined} />
      <Bubbles messages={messages} userId={user.id} mine={(m) => m.sender_id === user.id || (space === "admin" && m.sender_side === "ecole")} />
      <Form action={sendMessage} className="mt-5 max-w-3xl" resetOnSuccess>
        <input type="hidden" name="space" value={space} /><input type="hidden" name="conversation_id" value={id} />
        <label htmlFor="body" className="label">Votre réponse</label>
        <textarea id="body" name="body" rows={4} maxLength={4000} className="input" />
        <div className="mt-3"><Submit>Envoyer</Submit></div>
      </Form>
      {canReport && (
        <div className="mt-6 max-w-3xl text-sm text-slate-600">
          <p>{adapt("L'administration ne lit cette conversation que si l'élève ou l'enseignant la signale.", active.school_type)}</p>
          {mine?.length ? <p role="status" className="mt-2 font-semibold text-navy">Vous avez signalé cette conversation : l&apos;administration peut la lire.</p> : (
            <details className="mt-2">
              <summary className="link cursor-pointer">Signaler cette conversation</summary>
              <Form action={reportConversation} className="card mt-3 space-y-3">
                <input type="hidden" name="space" value={space} /><input type="hidden" name="conversation_id" value={id} />
                <p>L&apos;administration pourra lire toute la conversation. L&apos;autre personne n&apos;est pas prévenue.</p>
                <div><label htmlFor="reason" className="label">Que se passe-t-il ? (facultatif)</label>
                  <textarea id="reason" name="reason" rows={3} maxLength={500} className="input" /></div>
                <Submit>Signaler à l&apos;administration</Submit>
              </Form>
            </details>
          )}
        </div>
      )}
    </>
  );
}

function Bubbles({ messages, userId, mine }: { messages: Message[]; userId?: string; mine: (m: Message) => boolean }) {
  return (
    <ol className="max-w-3xl space-y-3">
      {messages.map((m) => (
        <li key={m.id} className={"flex " + (mine(m) ? "justify-end" : "justify-start")}>
          <div className={"max-w-[85%] rounded-2xl px-4 py-3 " + (mine(m) ? "bg-sky-100" : "card")}>
            <p className="text-xs text-slate-500">{m.sender_id === userId ? "Vous" : m.sender_name} · {fmtShort(m.created_at)}</p>
            <p className="mt-1 text-sm break-words whitespace-pre-line text-slate-800">{m.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Conversation signalée : l'administration lit, sans pouvoir y écrire, jusqu'à ce qu'elle la marque comme traitée. */
async function ReportedView({ id }: { id: string }) {
  const { supabase, schoolId, base, active } = await context("admin");
  const [{ data: rep }, { data: msgs }] = await Promise.all([
    supabase.rpc("reported_conversations", { p_school: schoolId }).eq("id", id),
    supabase.from("messages").select("id, sender_id, sender_side, sender_name, body, created_at").eq("conversation_id", id).order("created_at", { ascending: false }).limit(200),
  ]);
  const reports = (rep ?? []) as Report[];
  if (!reports.length) notFound();
  const tr = (x: string) => adapt(x, active.school_type);
  return (
    <>
      <Link href={base} className="link text-sm">← Messages</Link>
      <PageHeader title={reports[0].subject} subtitle={`${reports[0].student_name} et ${reports[0].teacher_name}`} />
      <div className="card mb-5 max-w-3xl space-y-2 text-sm">
        {reports.map((x) => <p key={x.reporter_role}><strong>{x.reporter_role === "eleve" ? tr("Signalée par l'élève") : "Signalée par l'enseignant"}</strong> le {fmtShort(x.reported_at)}{x.reason ? ` : « ${x.reason} »` : ", sans précision."}</p>)}
        <p className="text-slate-600">Vous lisez cette conversation parce qu&apos;elle vous a été signalée. Une fois le signalement traité, elle redevient privée.</p>
        <Form action={closeReport}><input type="hidden" name="conversation_id" value={id} /><Submit className="btn-secondary">Marquer comme traité</Submit></Form>
      </div>
      <Bubbles messages={((msgs ?? []) as Message[]).reverse()} mine={(m) => m.sender_side === "ecole"} />
    </>
  );
}

// ------------------------------------------------------------------ Nouveau message
type Person = { id: string; first_name: string; last_name: string; matricule?: string | null };
const name = (p: Person) => `${p.last_name.toUpperCase()} ${p.first_name}`;

export async function NewConversation({ space, searchParams }: { space: Space; searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, schoolId, side, base, active } = await context(space);
  const adult = isAdultSchool(active.school_type);
  const staff = picksStudent(space) && sp.a === "personnel"; // écrire à l'administration ou à un enseignant
  let students: Person[] = [];
  if (space === "parent") {
    students = await familyKids(supabase, schoolId);
  } else if (picksStudent(space) && !staff) {
    // RLS : la direction voit tous ses élèves, l'enseignant seulement ceux de ses classes
    for (let from = 0; ; from += 1000) {
      const { data } = await supabase.from("students").select("id, first_name, last_name, matricule").eq("school_id", schoolId).eq("status", "actif").order("last_name").order("first_name").order("id").range(from, from + 999);
      students.push(...(data ?? []));
      if ((data ?? []).length < 1000) break;
    }
  }
  const student = students.find((s) => s.id === sp.eleve) ?? (space === "parent" && students.length === 1 ? students[0] : undefined);
  const needsStudent = space !== "eleve" && !staff;
  const { data: rcp } = !needsStudent || student ? await supabase.rpc("message_recipients", { p_school: schoolId, p_side: side, p_student: student?.id ?? null }) : { data: [] };
  // Un message préparé depuis le suivi s'adresse aux parents, sauf après le bac
  const toParents = space === "admin" && !adult && !!sp.modele;
  const recipients = ((rcp ?? []) as Recipient[]).filter((x) => !toParents || x.value.startsWith("parent:")).map((x) => ({ value: x.value, label: x.detail ? `${x.name} (${x.detail})` : x.name }));
  // Message préparé depuis les actions conseillées : l'administration le relit, le modifie et l'envoie elle-même
  let model: ReturnType<typeof draft> = null;
  if (space === "admin" && student && sp.modele) {
    const [{ data: al }, { data: subj }] = await Promise.all([
      supabase.rpc("student_alerts", { p_school: schoolId, p_student: student.id }), supabase.rpc("student_subjects", { p_school: schoolId, p_students: [student.id] })]);
    const a = ((al ?? []) as Alert[])[0];
    if (a) model = draft(sp.modele, a, (subj ?? []) as SubjectRow[], adult, active.school_name);
  }
  return (
    <>
      <Link href={base} className="link text-sm">← Messages</Link>
      <PageHeader title="Nouveau message" />
      {picksStudent(space) && (
        <nav aria-label="À qui écrire" className="mb-5 flex flex-wrap gap-2">
          {[["", space === "admin" ? (adult ? "Un étudiant" : "Un élève ou ses parents/tuteurs") : (adult ? "Un étudiant" : "Un élève")], ["?a=personnel", space === "admin" ? "Un enseignant" : "L'administration ou un collègue"]].map(([q, label]) => {
            const on = staff === (q !== "");
            return <Link key={label} href={`${base}/nouveau${q}`} aria-current={on ? "page" : undefined} className={on ? "btn-primary" : "btn-secondary"}>{label}</Link>;
          })}
        </nav>
      )}
      {needsStudent && !students.length ? <Empty>{side === "famille" ? "Aucun dossier actif. Contactez le secrétariat." : "Aucun élève pour le moment."}</Empty> : (
        <div className="max-w-2xl space-y-5">
          {needsStudent && (space !== "parent" || students.length > 1) && (
            <form method="get" className="card flex flex-wrap items-end gap-3">
              <div className="min-w-52 flex-1"><label htmlFor="eleve" className="label">{adult ? "Étudiant concerné" : "Élève concerné"}</label>
                <select id="eleve" name="eleve" defaultValue={student?.id ?? ""} className="input" required><option value="" disabled>Choisir…</option>{students.map((s) => <option key={s.id} value={s.id}>{name(s)}{s.matricule ? ` · N° ${s.matricule}` : ""}</option>)}</select></div>
              <button className="btn-secondary">{student ? "Changer" : "Continuer"}</button>
            </form>
          )}
          {(!needsStudent || student) && !recipients.length && <Empty>{!student ? (staff ? "Aucun enseignant n'a encore de compte." : "Aucun dossier actif. Contactez le secrétariat.")
            : toParents ? `Aucun parent/tuteur de ${student.first_name} n'a encore de compte.` : space === "admin" && !adult ? `Ni ${student.first_name} ni ses parents/tuteurs n'ont encore de compte.` : `${student.first_name} n'a pas encore de compte.`} {space === "admin" && student && <Link href="/admin/acces" className="link">Créer les accès</Link>}</Empty>}
          {recipients.length > 0 && (
            <Form key={student?.id ?? "personnel"} action={startConversation} className="card space-y-4">
              <input type="hidden" name="space" value={space} />{student && <input type="hidden" name="student_id" value={student.id} />}
              <Field name="to" label="Destinataire" required>
                <select id="f-to" name="to" className="input" defaultValue={recipients.length === 1 ? recipients[0].value : ""}>
                  <option value="" disabled>Choisir…</option>{recipients.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
              </Field>
              <Field name="subject" label="Objet" required placeholder="ex. Demande de rendez-vous" defaultValue={model?.subject} />
              <Field name="body" label="Message" required><textarea id="f-body" name="body" rows={model ? 12 : 6} maxLength={4000} className="input" defaultValue={model?.body} /></Field>
              {model && <p className="text-sm text-slate-600">Message préparé à partir du suivi : relisez-le et modifiez-le avant de l&apos;envoyer.</p>}
              <Submit>Envoyer</Submit>
              <p className="text-xs text-slate-500">{space === "admin" ? "L'administration et la personne choisie peuvent lire cette conversation."
                : `Seuls vous et ${recipients.length === 1 && recipients[0].value === "administration" ? "l'administration" : "le destinataire choisi"} pouvez lire cette conversation.`}
                {(space === "eleve" || (space === "enseignant" && !staff)) && adapt(" Entre un enseignant et un élève, l'administration ne la lit que si l'un des deux la signale.", active.school_type)}</p>
            </Form>
          )}
        </div>
      )}
    </>
  );
}
