import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { sendMessage, startConversation } from "@/app/actions/messages";
import { AutoRefresh } from "./auto-refresh";
import { Field, Form, Submit } from "./form";
import { Badge, Empty, PageHeader } from "./ui";
import { requireRole } from "@/lib/auth";
import { familyKids } from "@/lib/family";
import { fmtShort } from "@/lib/distance";
import { draft, type SubjectRow } from "@/lib/conseils";
import { SPACE, type Conversation, type Message, type Space } from "@/lib/messages";
import type { Alert } from "@/lib/suivi";
import { adapt, isAdultSchool } from "@/lib/terms";

async function context(space: Space) {
  const ctx = await requireRole(SPACE[space].role);
  // Au collège et au lycée, ce sont les parents qui écrivent à l'école
  if (space === "eleve" && !isAdultSchool(ctx.active.school_type)) redirect("/eleve");
  return { ...ctx, ...SPACE[space] };
}

// ------------------------------------------------------------------ Liste
export async function ConversationList({ space }: { space: Space }) {
  const { supabase, schoolId, side, base, active } = await context(space);
  const tr = (x: string) => adapt(x, active.school_type);
  const { data } = await supabase.rpc("my_conversations", { p_school: schoolId, p_side: side });
  const rows = (data ?? []) as Conversation[];
  return (
    <>
      <AutoRefresh seconds={60} />
      <PageHeader title="Messages" subtitle={side === "famille" ? "Vos échanges avec l'administration et les enseignants." : tr("Vos échanges avec les familles.")}
        actions={<Link href={`${base}/nouveau`} className="btn-primary">Nouveau message</Link>} />
      {!rows.length ? <Empty>Aucune conversation pour le moment.</Empty> : (
        <ul className="space-y-2">
          {rows.map((c) => (
            <li key={c.id}>
              <Link href={`${base}/${c.id}`} className="card flex items-start justify-between gap-4 transition hover:ring-navy-600">
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2"><strong className="text-navy">{c.other_name}</strong>{Number(c.unread) > 0 && <Badge tone="red">{c.unread} non lu(s)</Badge>}</span>
                  <span className={"block truncate text-sm " + (Number(c.unread) ? "font-semibold text-navy" : "text-slate-700")}>{c.subject}</span>
                  <span className="block truncate text-sm text-slate-500">{c.excerpt}</span>
                  {side !== "famille" && <span className="block text-xs text-slate-500">{tr("Élève")} : {c.student_name}</span>}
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
  const { supabase, schoolId, side, base, user } = await context(space);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: ok } = await supabase.rpc("in_conversation", { p_conv: id, p_side: side });
  if (!ok) notFound();
  const [{ data: list }, { data: msgs }] = await Promise.all([
    supabase.rpc("my_conversations", { p_school: schoolId, p_side: side }).eq("id", id).maybeSingle(),
    supabase.from("messages").select("id, sender_id, sender_side, sender_name, body, created_at").eq("conversation_id", id).order("created_at", { ascending: false }).limit(200),
    supabase.rpc("mark_conversation_read", { p_conv: id, p_side: side }),
  ]);
  const c = list as Conversation | null;
  const messages = ((msgs ?? []) as Message[]).reverse();
  const mySide = side === "famille" ? "famille" : "ecole";
  return (
    <>
      <AutoRefresh seconds={30} />
      <Link href={base} className="link text-sm">← Messages</Link>
      <PageHeader title={c?.subject ?? "Conversation"} subtitle={c ? `${c.other_name} · au sujet de ${c.student_name}` : undefined} />
      <ol className="max-w-3xl space-y-3">
        {messages.map((m) => {
          const mine = m.sender_side === mySide;
          return (
            <li key={m.id} className={"flex " + (mine ? "justify-end" : "justify-start")}>
              <div className={"max-w-[85%] rounded-2xl px-4 py-3 " + (mine ? "bg-sky-100" : "card")}>
                <p className="text-xs text-slate-500">{m.sender_id === user.id ? "Vous" : m.sender_name} · {fmtShort(m.created_at)}</p>
                <p className="mt-1 text-sm break-words whitespace-pre-line text-slate-800">{m.body}</p>
              </div>
            </li>
          );
        })}
      </ol>
      <Form action={sendMessage} className="mt-5 max-w-3xl" resetOnSuccess>
        <input type="hidden" name="space" value={space} /><input type="hidden" name="conversation_id" value={id} />
        <label htmlFor="body" className="label">Votre réponse</label>
        <textarea id="body" name="body" rows={4} maxLength={4000} className="input" />
        <div className="mt-3"><Submit>Envoyer</Submit></div>
      </Form>
    </>
  );
}

// ------------------------------------------------------------------ Nouveau message
type Person = { id: string; first_name: string; last_name: string; matricule?: string | null };
const name = (p: Person) => `${p.last_name.toUpperCase()} ${p.first_name}`;

export async function NewConversation({ space, searchParams }: { space: Space; searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, schoolId, side, base, user, active } = await context(space);
  const adult = isAdultSchool(active.school_type);
  let students: Person[] = [];
  let recipients: { value: string; label: string }[] = [];
  if (side === "famille") {
    students = await familyKids(supabase, schoolId, space === "eleve" ? { userId: user.id } : undefined);
  } else {
    // RLS : la direction voit tous ses élèves, l'enseignant seulement ceux de ses classes
    for (let from = 0; ; from += 1000) {
      const { data } = await supabase.from("students").select("id, first_name, last_name, matricule").eq("school_id", schoolId).eq("status", "actif").order("last_name").order("first_name").order("id").range(from, from + 999);
      students.push(...(data ?? []));
      if ((data ?? []).length < 1000) break;
    }
  }
  const student = students.find((s) => s.id === sp.eleve) ?? (side === "famille" && students.length === 1 ? students[0] : undefined);
  if (student && side === "famille") {
    const { data: enr } = await supabase.from("enrollments").select("class_id, academic_years!inner(is_current)").eq("student_id", student.id).eq("status", "actif").eq("academic_years.is_current", true);
    const { data: cs } = enr?.length ? await supabase.from("class_subjects").select("subjects(name), teachers(id, first_name, last_name)").in("class_id", enr.map((e) => e.class_id)) : { data: [] };
    const by = new Map<string, { t: Person; subjects: string[] }>();
    for (const c of (cs ?? []) as unknown as { subjects: { name: string }; teachers: Person | null }[]) {
      if (!c.teachers) continue;
      const e = by.get(c.teachers.id) ?? { t: c.teachers, subjects: [] };
      e.subjects.push(c.subjects.name); by.set(c.teachers.id, e);
    }
    recipients = [{ value: "administration", label: "Administration de l'établissement" },
      ...[...by.values()].sort((a, b) => a.t.last_name.localeCompare(b.t.last_name)).map((e) => ({ value: e.t.id, label: `${name(e.t)} (${e.subjects.join(", ")})` }))];
  } else if (student) {
    const { data } = await supabase.rpc("student_family_accounts", { p_student: student.id });
    recipients = ((data ?? []) as { user_id: string; name: string; relationship: string }[])
      .filter((p) => !adult || p.relationship === "étudiant").map((p) => ({ value: p.user_id, label: `${p.name} (${p.relationship})` }));
  }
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
      {!students.length ? <Empty>{side === "famille" ? "Aucun dossier actif. Contactez le secrétariat." : "Aucun élève pour le moment."}</Empty> : (
        <div className="max-w-2xl space-y-5">
          {(side !== "famille" || students.length > 1) && (
            <form method="get" className="card flex flex-wrap items-end gap-3">
              <div className="min-w-52 flex-1"><label htmlFor="eleve" className="label">{adult ? "Étudiant concerné" : "Élève concerné"}</label>
                <select id="eleve" name="eleve" defaultValue={student?.id ?? ""} className="input" required><option value="" disabled>Choisir…</option>{students.map((s) => <option key={s.id} value={s.id}>{name(s)}{s.matricule ? ` · N° ${s.matricule}` : ""}</option>)}</select></div>
              <button className="btn-secondary">{student ? "Changer" : "Continuer"}</button>
            </form>
          )}
          {student && !recipients.length && <Empty>{adult ? `${student.first_name} n'a pas encore de compte.` : `Aucun responsable de ${student.first_name} n'a encore de compte.`} {space === "admin" && <Link href="/admin/acces" className="link">Créer les accès</Link>}</Empty>}
          {student && recipients.length > 0 && (
            <Form key={student.id} action={startConversation} className="card space-y-4">
              <input type="hidden" name="space" value={space} /><input type="hidden" name="student_id" value={student.id} />
              <Field name="to" label="Destinataire" required>
                <select id="f-to" name="to" className="input" defaultValue={recipients.length === 1 ? recipients[0].value : ""}>
                  <option value="" disabled>Choisir…</option>{recipients.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
              </Field>
              <Field name="subject" label="Objet" required placeholder="ex. Demande de rendez-vous" defaultValue={model?.subject} />
              <Field name="body" label="Message" required><textarea id="f-body" name="body" rows={model ? 12 : 6} maxLength={4000} className="input" defaultValue={model?.body} /></Field>
              {model && <p className="text-sm text-slate-600">Message préparé à partir du suivi : relisez-le et modifiez-le avant de l&apos;envoyer.</p>}
              <Submit>Envoyer</Submit>
              <p className="text-xs text-slate-500">Seuls {side === "famille" ? "vous et le destinataire choisi" : (adult ? "cet étudiant et " : "ce responsable et ") + (space === "admin" ? "l'administration" : "vous")} pouvez lire cette conversation.</p>
            </Form>
          )}
        </div>
      )}
    </>
  );
}
