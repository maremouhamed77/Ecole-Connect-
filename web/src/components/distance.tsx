import Link from "next/link";
import { CalendarClock, ExternalLink, FileText, Link2, Video } from "lucide-react";
import { Badge } from "./ui";
import {
  fmtShort, fmtWhen, sessionState, STATE_LABEL, STATE_TONE, WORK_LABEL, WORK_TONE,
  type SessionRow, type WorkRow, type WorkStatus,
} from "@/lib/distance";

const tName = (t?: { first_name: string; last_name: string } | null) => (t ? `${t.first_name} ${t.last_name.toUpperCase()}` : null);

/** Carte d'un cours en ligne. `action` : bouton ou lien affiché à droite. */
export function SessionCard({ s, action, extra }: { s: SessionRow; action?: React.ReactNode; extra?: React.ReactNode }) {
  const st = sessionState(s);
  return (
    <li className={"card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between " + (st === "en_cours" ? "ring-2 ring-emerald-300" : "")}>
      <div className="flex min-w-0 gap-3">
        <span className={"grid h-11 w-11 shrink-0 place-items-center rounded-xl " + (st === "en_cours" ? "bg-emerald-50 text-emerald-700" : "bg-sky-100 text-navy-600")}>
          <Video size={20} aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-navy">{s.title}</p>
          <p className="text-sm text-slate-600">
            {[s.classes?.name, s.subjects?.name, tName(s.teachers)].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <CalendarClock size={14} aria-hidden /> <span className="first-letter:uppercase">{fmtWhen(s.starts_at)}</span> · {s.duration_min} min
            <Badge tone={STATE_TONE[st]}>{STATE_LABEL[st]}</Badge>
          </p>
          {s.notes && <p className="mt-1 text-sm text-slate-600">{s.notes}</p>}
          {extra}
        </div>
      </div>
      {action && <div className="flex shrink-0 flex-wrap gap-2">{action}</div>}
    </li>
  );
}

/** Bouton « Rejoindre » pour l'élève : actif 15 minutes avant le début et pendant le cours. */
export function JoinButton({ s, joined }: { s: SessionRow; joined: boolean }) {
  const st = sessionState(s);
  if (st === "ouvert" || st === "en_cours")
    return (
      <a href={`/eleve/cours-en-ligne/rejoindre/${s.id}`} target="_blank" rel="noopener" className="btn-primary">
        <Video size={16} aria-hidden /> Rejoindre le cours
      </a>
    );
  if (st === "termine") return <Badge tone={joined ? "green" : "red"}>{joined ? "Présent(e)" : "Absent(e) en ligne"}</Badge>;
  if (st === "annule") return null;
  return <span className="text-xs text-slate-500">Le bouton s&apos;active 15 min avant</span>;
}

export function WorkCard({ w, status, href, extra, action }: {
  w: WorkRow; status?: WorkStatus; href?: string; extra?: React.ReactNode; action?: React.ReactNode;
}) {
  const title = href ? <Link href={href} className="font-semibold text-navy hover:underline">{w.title}</Link> : <p className="font-semibold text-navy">{w.title}</p>;
  return (
    <li className="card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 gap-3">
          <span className={"grid h-11 w-11 shrink-0 place-items-center rounded-xl " + (w.kind === "devoir" ? "bg-accent-50 text-amber-700" : "bg-sky-100 text-navy-600")}>
            <FileText size={20} aria-hidden />
          </span>
          <div className="min-w-0">
            {title}
            <p className="text-sm text-slate-600">
              {[w.kind === "devoir" ? "Devoir" : "Ressource", w.classes?.name, w.subjects?.name, tName(w.teachers)].filter(Boolean).join(" · ")}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {w.delegate_id ? `Noté par ${w.delegate ? `${w.delegate.first_name} ${w.delegate.last_name.charAt(0)}.` : "la"} (délégation de classe) le ` : "Publié le "}{fmtShort(w.created_at)}{w.due_at && <> · <strong className="text-slate-700">à rendre avant le {fmtShort(w.due_at)}</strong></>}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {status && <Badge tone={WORK_TONE[status]}>{WORK_LABEL[status]}</Badge>}
          {action}
        </div>
      </div>
      {w.body && <p className="mt-3 text-sm whitespace-pre-line text-slate-700">{w.body}</p>}
      {w.link_url && (
        <a href={w.link_url} target="_blank" rel="noopener noreferrer" className="link mt-2 inline-flex items-center gap-1.5 text-sm">
          <Link2 size={14} aria-hidden /> Ouvrir le document ou le lien <ExternalLink size={12} aria-hidden />
        </a>
      )}
      {extra}
    </li>
  );
}

export function SectionTitle({ children, count }: { children: React.ReactNode; count?: number }) {
  return <h2 className="mt-8 mb-3 flex items-center gap-2 font-semibold text-navy">{children}{count != null && <span className="badge bg-slate-100 text-slate-600">{count}</span>}</h2>;
}

export const SESSION_SELECT = "id, title, starts_at, duration_min, meeting_url, notes, cancelled, class_id, classes(name), subjects(name), teachers(first_name, last_name)";
export const WORK_SELECT = "id, kind, title, body, link_url, due_at, created_at, class_id, delegate_id, classes(name), subjects(name), teachers(first_name, last_name), delegate:students!assignments_delegate_id_fkey(first_name, last_name)";
