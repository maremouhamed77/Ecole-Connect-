import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CalendarDays, Clock3, FileText, Lightbulb, MapPin, Settings2, UserRound, Users } from "lucide-react";
import { decideIdea, deleteActivity, deleteFile, deleteLifeEvent, pairMentor, participate, proposeIdea, removeSignup, saveLife } from "@/app/actions/vie-ecole";
import { requireRole, type Role } from "@/lib/auth";
import { todayDakar } from "@/lib/distance";
import { familyKids, type Kid } from "@/lib/family";
import { loadInfos } from "@/lib/family-data";
import { fmtDateTime } from "@/lib/format";
import { currentClasses } from "@/lib/school";
import { adapt, isAdultSchool } from "@/lib/terms";
import {
  ACTIVITY, fmtLimit, fmtWhen, loadActivities, loadCounts, loadFiles, loadLifeEvents, loadPeople, loadSections,
  type Activity, type Delegate, type LifeEvent, type LifeFile, type Pair, type Person, type Section, type Signup,
} from "@/lib/vie-ecole";
import { ConfirmAction, Field, Form, Submit } from "./form";
import { LifeIcon, lifeGradient } from "./life-icon";
import { LifeUpload } from "./life-upload";
import { Stagger, StaggerItem } from "./motion";
import { KidSwitcher } from "./scolarite";
import { Badge, Empty, PageHeader } from "./ui";

const HOME: Record<Role, string> = { admin: "/admin", teacher: "/enseignant", parent: "/parent", student: "/eleve" };
type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function lifeContext(role: Role, enfant?: string) {
  const ctx = await requireRole(role);
  const family = role === "parent" || role === "student";
  const [kids, delegate] = await Promise.all([
    family ? familyKids(ctx.supabase, ctx.schoolId, role === "student" ? { userId: ctx.user.id } : undefined) : Promise.resolve([] as Kid[]),
    role === "student" ? ctx.supabase.rpc("my_delegate_class_ids").then((r) => !!(r.data as unknown[] | null)?.length) : Promise.resolve(false),
  ]);
  const kid = kids.find((k) => k.id === enfant) ?? kids[0] ?? null;
  return {
    ...ctx, role, kids, kid, delegate, base: `${HOME[role]}/vie-ecole`, q: kid && kids.length > 1 ? `?enfant=${kid.id}` : "",
    adult: isAdultSchool(ctx.active.school_type), tr: (x: string) => adapt(x, ctx.active.school_type),
  };
}
type Ctx = Awaited<ReturnType<typeof lifeContext>>;

// ------------------------------------------------------------------ Accueil de la rubrique : une tuile = une page
export async function LifeHub({ role, searchParams }: { role: Role; searchParams: Promise<Search> }) {
  const c = await lifeContext(role, one((await searchParams).enfant));
  const [sections, activities, events, ideas] = await Promise.all([
    loadSections(c.supabase, c.schoolId), loadActivities(c.supabase, c.schoolId), loadLifeEvents(c.supabase, c.schoolId, 50),
    role === "admin" ? c.supabase.from("life_activities").select("id", { count: "exact", head: true }).eq("school_id", c.schoolId).eq("status", "proposee").then((r) => r.count ?? 0) : Promise.resolve(0),
  ]);
  const next = sections.some((s) => s.kind === "evenements") ? events[0] : undefined;
  const eventsSlug = sections.find((s) => s.kind === "evenements")?.slug;
  const delegatesSlug = sections.find((s) => s.kind === "delegues")?.slug;
  const now = (s: Section) => {
    if (s.kind === "evenements") return events.length ? `${events.length} à venir` : null;
    const n = activities.filter((a) => a.section_id === s.id).length;
    return n ? `${n} en cours` : null;
  };
  return (
    <>
      <PageHeader title="Vie de l'école" subtitle={"Ce qui se passe dans votre établissement, et comment y participer."}
        actions={role === "admin" ? <Link href="/admin/vie-ecole/rubriques" className="btn-secondary"><Settings2 size={16} aria-hidden /> Gérer les rubriques</Link> : undefined} />
      <KidSwitcher kids={c.kids} current={c.kid} path={c.base} />
      {ideas > 0 && (
        <Link href="/admin/vie-ecole/idees" className="card mb-5 flex items-center justify-between gap-3 transition hover:-translate-y-0.5">
          <span className="flex items-center gap-3 font-semibold text-navy"><Lightbulb size={20} className="text-amber-600" aria-hidden />{ideas === 1 ? "1 idée d'un délégué attend votre réponse" : `${ideas} idées de délégués attendent votre réponse`}</span>
          <ArrowRight size={18} aria-hidden />
        </Link>
      )}
      {next && (
        <Link href={`${c.base}/${eventsSlug}${c.q}`} className="mb-5 block rounded-3xl bg-sky-100 p-5 text-navy ring-1 ring-sky/50 dark:bg-gradient-to-r dark:from-[#E11D2E] dark:to-[#7A1030] dark:text-white dark:shadow-lg dark:ring-0 transition duration-200 hover:-translate-y-0.5 sm:p-6">
          <p className="text-xs font-semibold text-navy-600 dark:text-white/80">Prochain rendez-vous</p>
          <p className="mt-1 text-xl font-bold sm:text-2xl">{next.title}</p>
          <p className="mt-1 text-sm dark:text-white/90">{fmtWhen(next.starts_at)}{next.location ? ` · ${next.location}` : ""}</p>
        </Link>
      )}
      {!sections.length ? <Empty>{role === "admin" ? "Toutes les rubriques sont masquées. Ouvrez « Gérer les rubriques » pour en afficher." : "Aucune rubrique n'est ouverte pour le moment."}</Empty> : (
        <Stagger as="ul" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
          {sections.map((s, i) => (
            <StaggerItem key={s.id} as="li" hover>
              <Link href={`${c.base}/${s.slug}${c.q}`} className={"relative flex h-full min-h-40 flex-col justify-between overflow-hidden rounded-3xl p-4 sm:p-5 dark:shadow-lg " + lifeGradient(i)}>
                <span aria-hidden className="absolute -right-5 -bottom-6 opacity-15"><LifeIcon name={s.icon} size={120} /></span>
                <span className="flex items-start justify-between gap-2">
                  <span className="grid size-11 place-items-center rounded-2xl bg-panel dark:bg-black/25"><LifeIcon name={s.icon} /></span>
                  {now(s) && <span className="rounded-full bg-panel dark:bg-black/35 whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold">{now(s)}</span>}
                </span>
                <span className="relative mt-4 block">
                  <span className="block text-base leading-tight font-bold sm:text-lg">{c.tr(s.title)}</span>
                  {s.intro && <span className="mt-1 hidden text-sm leading-snug sm:block">{c.tr(s.intro)}</span>}
                </span>
              </Link>
            </StaggerItem>
          ))}
        </Stagger>
      )}
      {c.delegate && delegatesSlug && (
        <Link href={`${c.base}/${delegatesSlug}#proposer`} className="btn-primary mt-6 w-full sm:w-auto"><Lightbulb size={18} aria-hidden /> Proposer une idée à l&apos;établissement</Link>
      )}
    </>
  );
}

// ------------------------------------------------------------------ Page d'une rubrique
export async function LifeSection({ role, params, searchParams }: { role: Role; params: Promise<{ rubrique: string }>; searchParams: Promise<Search> }) {
  const [{ rubrique }, sp] = await Promise.all([params, searchParams]);
  const c = await lifeContext(role, one(sp.enfant));
  const sections = await loadSections(c.supabase, c.schoolId, role === "admin");
  const section = sections.find((s) => s.slug === rubrique);
  if (!section) notFound();
  const family = role === "parent" || role === "student";
  const choices = section.kind !== "delegues" && section.kind !== "affichage";
  return (
    <>
      <PageHeader title={c.tr(section.title)} subtitle={section.intro ? c.tr(section.intro) : undefined}
        actions={role === "admin" && !section.visible ? <Badge tone="amber">Masquée aux familles et aux enseignants</Badge> : undefined} />
      <nav aria-label="Rubriques" className="mb-5 flex gap-2 overflow-x-auto p-1 [scrollbar-width:none]">
        <Link href={c.base + c.q} className="shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium text-slate-600 ring-1 ring-slate-200 hover:bg-sky-50">Toutes</Link>
        {[section, ...sections.filter((s) => s.visible && s.id !== section.id)].map((s) => (
          <Link key={s.id} href={`${c.base}/${s.slug}${c.q}`} aria-current={s.id === section.id ? "page" : undefined}
            className={"shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium " + (s.id === section.id ? "bg-navy text-white" : "text-slate-600 ring-1 ring-slate-200 hover:bg-sky-50")}>{c.tr(s.title)}</Link>
        ))}
      </nav>
      {family && choices && <KidSwitcher kids={c.kids} current={c.kid} path={`${c.base}/${section.slug}`} />}
      {section.kind === "delegues" ? <Delegates c={c} sections={sections} />
        : section.kind === "affichage" ? <Board c={c} />
        : <Cards c={c} section={section} editId={one(sp.modifier)} delegatesSlug={sections.find((s) => s.kind === "delegues" && s.visible)?.slug} />}
    </>
  );
}

type Item = Omit<Activity, "section_id" | "status" | "proposed_by" | "reply"> & { signup: boolean };
const fromEvent = (e: LifeEvent): Item => ({ ...e, contact: null, schedule: null, signup: e.signup_open });

async function Cards({ c, section, editId, delegatesSlug }: { c: Ctx; section: Section; editId?: string; delegatesSlug?: string }) {
  const isEvents = section.kind === "evenements", admin = c.role === "admin";
  const [items, counts, { data: su }, pairs, classes] = await Promise.all([
    isEvents ? loadLifeEvents(c.supabase, c.schoolId).then((r) => r.map(fromEvent))
      : loadActivities(c.supabase, c.schoolId, { sectionId: section.id, past: admin }).then((r) => r.map((a): Item => ({ ...a, signup: true }))),
    loadCounts(c.supabase, c.schoolId),
    c.role === "teacher" ? Promise.resolve({ data: [] }) : c.supabase.from("life_signups").select("id, activity_id, event_id, student_id, role, mentor_id").eq("school_id", c.schoolId).order("created_at").limit(5000),
    section.kind === "parrainage" && !admin && c.role !== "teacher" ? c.supabase.rpc("my_pairs").then((r) => (r.data ?? []) as Pair[]) : Promise.resolve([] as Pair[]),
    admin ? currentClasses(c.supabase, c.schoolId) : Promise.resolve([]),
  ]);
  const shown = new Set(items.map((i) => i.id));
  const signups = ((su ?? []) as Signup[]).filter((s) => shown.has((s.activity_id ?? s.event_id)!));
  const people = admin ? await loadPeople(c.supabase, signups.map((s) => s.student_id)) : new Map<string, Person>();
  const column = isEvents ? "event_id" as const : "activity_id" as const;
  const files = await loadFiles(c.supabase, c.schoolId, column, items.map((i) => i.id));
  const edit = admin ? items.find((i) => i.id === editId) : undefined;
  return (
    <>
      {admin && <LifeForm key={edit?.id ?? "new"} section={section} item={edit} classes={classes} base={`${c.base}/${section.slug}`} />}
      {!items.length ? (
        <Empty>
          {admin ? "Rien n'est publié dans cette rubrique. Utilisez le formulaire ci-dessus." : "Rien n'est prévu pour le moment."}
          {!admin && delegatesSlug && <span className="mt-3 block"><Link href={`${c.base}/${delegatesSlug}${c.delegate ? "#proposer" : ""}`} className="link">{c.delegate ? "Proposer une idée" : "Une idée ? Parlez-en aux délégués de classe"}</Link></span>}
        </Empty>
      ) : (
        <Stagger as="ul" className="grid items-start gap-4 lg:grid-cols-2">
          {items.map((i) => (
            <StaggerItem key={i.id} as="li" className="card">
              <LifeCard c={c} section={section} i={i} n={counts.get(i.id) ?? 0} signups={signups.filter((s) => (s.activity_id ?? s.event_id) === i.id)} people={people} files={files.filter((x) => x[column] === i.id)} pairs={pairs.filter((p) => p.activity_id === i.id && p.student_id === c.kid?.id)} />
            </StaggerItem>
          ))}
        </Stagger>
      )}
    </>
  );
}

function LifeCard({ c, section, i, n, signups, people, files, pairs }: { files: LifeFile[]; c: Ctx; section: Section; i: Item; n: number; signups: Signup[]; people: Map<string, Person>; pairs: Pair[] }) {
  const isEvent = section.kind === "evenements", admin = c.role === "admin";
  const full = i.capacity !== null && n >= i.capacity;
  const closed = !!i.signup_until && i.signup_until < todayDakar();
  const line = "flex items-start gap-2 text-sm text-slate-600";
  const photos = files.filter((x) => x.mime.startsWith("image/")), docs = files.filter((x) => !x.mime.startsWith("image/"));
  return (
    <>
      {photos.length > 0 && (
        <div className={"mb-4 grid gap-2 " + (photos.length > 1 ? "grid-cols-2" : "")}>
          {photos.map((x) => (
            <a key={x.id} href={`/vie-ecole/fichier/${x.id}`} target="_blank" rel="noopener" className="block overflow-hidden rounded-xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/vie-ecole/fichier/${x.id}`} alt={`Photo : ${i.title}`} loading="lazy" className="aspect-video w-full object-cover transition duration-300 hover:scale-105" />
            </a>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-lg font-bold text-navy">{i.title}</h2>
        <span className="flex flex-wrap gap-1">{i.classes && <Badge tone="sky">{i.classes.name}</Badge>}{i.signup && full && <Badge tone="amber">Complet</Badge>}</span>
      </div>
      {i.description && <p className="mt-2 text-sm whitespace-pre-line text-slate-700">{i.description}</p>}
      <div className="mt-3 space-y-1.5">
        {i.starts_at && <p className={line}><CalendarDays size={16} className="mt-0.5 shrink-0" aria-hidden />{fmtWhen(i.starts_at)}</p>}
        {i.schedule && <p className={line}><Clock3 size={16} className="mt-0.5 shrink-0" aria-hidden />{i.schedule}</p>}
        {i.location && <p className={line}><MapPin size={16} className="mt-0.5 shrink-0" aria-hidden />{i.location}</p>}
        {i.contact && <p className={line}><UserRound size={16} className="mt-0.5 shrink-0" aria-hidden />Responsable : {i.contact}</p>}
        {i.signup && <p className={line}><Users size={16} className="mt-0.5 shrink-0" aria-hidden />{n === 0 ? "Aucun inscrit pour l'instant" : n === 1 ? "1 inscrit" : `${n} inscrits`}{i.capacity ? ` sur ${i.capacity} places` : ""}{i.signup_until ? ` · inscriptions jusqu'au ${fmtLimit(i.signup_until)}` : ""}</p>}
      </div>
      {docs.length > 0 && <ul className="mt-3 space-y-1.5">{docs.map((x) => <li key={x.id}><a href={`/vie-ecole/fichier/${x.id}`} target="_blank" rel="noopener" className="link inline-flex items-center gap-2 text-sm"><FileText size={16} aria-hidden />{x.name}</a></li>)}</ul>}
      {i.signup && (c.role === "student" || c.role === "parent") && <Join c={c} section={section} i={i} mine={signups.find((s) => s.student_id === c.kid?.id)} full={full} closed={closed} pairs={pairs} />}
      {admin && (
        <>
          <div className="mt-4 border-t border-slate-100 pt-3">
            {files.length > 0 && (
              <details className="mb-3 text-sm">
                <summary className="font-semibold text-navy">Gérer les fichiers ({files.length})</summary>
                <ul className="mt-2 space-y-2">{files.map((x) => <li key={x.id} className="flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 truncate">{x.name}</span><ConfirmAction action={deleteFile} hidden={{ id: x.id }} label="Supprimer" /></li>)}</ul>
              </details>
            )}
            <LifeUpload target={isEvent ? { event_id: i.id } : { activity_id: i.id }} />
          </div>
          {signups.length > 0 && <SignupList section={section} signups={signups} people={people} />}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <Link href={`${c.base}/${section.slug}?modifier=${i.id}#fiche`} className="btn-secondary btn-sm">Modifier</Link>
            <ConfirmAction action={isEvent ? deleteLifeEvent : deleteActivity} hidden={{ id: i.id }} label="Supprimer" confirmLabel={n ? `Supprimer avec ses inscriptions (${n})` : "Confirmer"} />
          </div>
        </>
      )}
    </>
  );
}

function Join({ c, section, i, mine, full, closed, pairs }: { c: Ctx; section: Section; i: Item; mine?: Signup; full: boolean; closed: boolean; pairs: Pair[] }) {
  const target: Record<string, string> = section.kind === "evenements" ? { event_id: i.id } : { activity_id: i.id };
  const kid = c.kid, who = c.role === "parent" ? kid?.first_name : null;
  const box = "mt-4 border-t border-slate-100 pt-3 text-sm";
  if (!kid) return null;
  const byParent = section.kind === "sortie" && c.role === "student" && !c.adult;
  if (i.class_id && i.class_id !== kid.classId) return <p className={box + " text-slate-500"}>{c.tr("Réservé aux élèves de cette classe.")}</p>;
  if (mine) {
    const label = mine.role === "parrain" ? "se propose comme parrain" : mine.role === "filleul" ? "demande un parrain" : "est inscrit(e)";
    const you = mine.role === "parrain" ? "Vous proposez votre aide" : mine.role === "filleul" ? "Vous demandez un parrain" : "Vous participez";
    return (
      <div className={box}>
        {pairs.map((p) => <p key={p.partner} className="mb-2 font-semibold text-navy">{p.side === "parrain" ? "Parrain" : "Filleul"} : {p.partner}{p.partner_class ? ` (${p.partner_class})` : ""}</p>)}
        {mine.role !== "participant" && !pairs.length && <p className="mb-2 text-slate-500">L&apos;établissement formera le binôme : le nom s&apos;affichera ici.</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge tone="green">{who ? `${who} ${label}` : you}</Badge>
          {!byParent && <ConfirmAction action={participate} hidden={{ ...target, student_id: kid.id, join: "0" }} label="Annuler l'inscription" className="btn-secondary btn-sm" />}
        </div>
      </div>
    );
  }
  if (byParent) return <p className={box + " text-slate-500"}>Un parent/tuteur vous inscrit depuis son espace.</p>;
  if (closed || full) return <p className={box + " text-slate-500"}>{closed ? "Les inscriptions sont terminées." : "Il n'y a plus de place."}</p>;
  const button = (label: string, role = "participant", cls = "btn-primary") => (
    <Form action={participate} className="flex-1">
      {Object.entries({ ...target, student_id: kid.id, join: "1", role }).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <Submit className={cls + " w-full"}>{label}</Submit>
    </Form>
  );
  return (
    <div className={box + " flex flex-wrap gap-2"}>
      {section.kind === "parrainage"
        ? <>{button(who ? `${who} veut aider` : "Je veux aider", "parrain")}{button(who ? `${who} cherche un parrain` : "Je cherche un parrain", "filleul", "btn-secondary")}</>
        : button(who ? `Inscrire ${who}` : "Je participe")}
    </div>
  );
}

function SignupList({ section, signups, people }: { section: Section; signups: Signup[]; people: Map<string, Person> }) {
  const label = (id: string) => { const p = people.get(id); return p ? `${p.name}${p.className ? ` · ${p.className}` : ""}` : "Dossier indisponible"; };
  const mentors = signups.filter((s) => s.role === "parrain");
  return (
    <details className="mt-4 rounded-xl bg-slate-50 p-3">
      <summary className="text-sm font-semibold text-navy">Voir les inscrits ({signups.length})</summary>
      <ul className="mt-2 divide-y divide-slate-100 text-sm">
        {signups.map((s) => (
          <li key={s.id} className="space-y-2 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{label(s.student_id)} {section.kind === "parrainage" && <Badge tone={s.role === "parrain" ? "green" : "sky"}>{s.role === "parrain" ? "Parrain" : "Cherche un parrain"}</Badge>}</span>
              <ConfirmAction action={removeSignup} hidden={{ id: s.id }} label="Retirer" />
            </div>
            {s.role === "filleul" && mentors.length > 0 && (
              <Form action={pairMentor} className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="id" value={s.id} />
                <select name="mentor_id" aria-label={`Parrain de ${label(s.student_id)}`} defaultValue={s.mentor_id ?? ""} key={s.mentor_id ?? ""} className="input min-w-0 flex-1">
                  <option value="">Pas encore de parrain</option>
                  {mentors.map((m) => <option key={m.id} value={m.student_id}>{label(m.student_id)}</option>)}
                </select>
                <Submit className="btn-secondary btn-sm">Enregistrer</Submit>
              </Form>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}

function LifeForm({ section, item, classes, base }: { section: Section; item?: Item; classes: { id: string; name: string }[]; base: string }) {
  const isEvent = section.kind === "evenements";
  return (
    <details id="fiche" className="card mb-6 scroll-mt-24" open={!!item}>
      <summary className="font-semibold text-navy">{item ? `Modifier « ${item.title} »` : isEvent ? "Ajouter un événement" : "Publier dans cette rubrique"}</summary>
      <Form action={saveLife} className="mt-4 grid gap-4 sm:grid-cols-6" resetOnSuccess={!item}>
        <input type="hidden" name="section_id" value={section.id} />
        {item && <input type="hidden" name="id" value={item.id} />}
        <Field name="title" label="Titre" required defaultValue={item?.title} className="sm:col-span-4" />
        <Field name="class_id" label="Pour qui" className="sm:col-span-2">
          <select id="f-class_id" name="class_id" className="input" defaultValue={item?.class_id ?? ""}>
            <option value="">Tout l&apos;établissement</option>
            {classes.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
          </select>
        </Field>
        <Field name="description" label="Description" className="sm:col-span-6"><textarea id="f-description" name="description" rows={4} className="input" defaultValue={item?.description ?? ""} /></Field>
        <Field name="date" label="Date" type="date" required={isEvent} hint={isEvent ? undefined : "Laissez vide pour une activité régulière."} defaultValue={item?.starts_at?.slice(0, 10)} className="sm:col-span-2" />
        <Field name="starts" label="Heure" type="time" defaultValue={item?.starts_at?.slice(11, 16)} className="sm:col-span-2" />
        <Field name="location" label="Lieu" defaultValue={item?.location} className="sm:col-span-2" />
        {!isEvent && <>
          <Field name="schedule" label="Horaires habituels" placeholder="ex. Mercredi, 15 h à 17 h" defaultValue={item?.schedule} className="sm:col-span-3" />
          <Field name="contact" label="Responsable" defaultValue={item?.contact} className="sm:col-span-3" />
        </>}
        {isEvent && <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-6"><input type="checkbox" name="signup_open" value="1" defaultChecked={item ? item.signup : true} className="h-4 w-4" /> Ouvrir les inscriptions</label>}
        <Field name="capacity" label="Nombre de places" type="number" hint="Laissez vide si illimité." defaultValue={item?.capacity} className="sm:col-span-3" />
        <Field name="signup_until" label="Inscriptions jusqu'au" type="date" defaultValue={item?.signup_until} className="sm:col-span-3" />
        <div className="flex flex-wrap gap-2 sm:col-span-6"><Submit>{item ? "Enregistrer" : "Publier"}</Submit>{item && <Link href={base} className="btn-secondary">Annuler</Link>}</div>
      </Form>
    </details>
  );
}

// ------------------------------------------------------------------ Délégués de classe
const STATUS = { proposee: ["amber", "En attente de réponse"], publiee: ["green", "Acceptée"], refusee: ["red", "Non retenue"] } as const;

async function Delegates({ c, sections }: { c: Ctx; sections: Section[] }) {
  const [{ data }, ideas] = await Promise.all([
    c.supabase.rpc("delegates_directory", { p_school: c.schoolId }),
    c.delegate && c.kid ? c.supabase.from("life_activities").select(ACTIVITY).eq("proposed_by", c.kid.id).order("created_at", { ascending: false }).limit(30).then((r) => (r.data ?? []) as unknown as Activity[]) : Promise.resolve([] as Activity[]),
  ]);
  const rows = (data ?? []) as Delegate[];
  const byClass = [...new Map(rows.map((r) => [r.class_id, r.class_name])).entries()];
  const manage = c.role === "admin" ? "/admin/classes" : c.role === "teacher" ? "/enseignant/classes" : null;
  const themes = sections.filter((s) => s.visible && s.kind !== "delegues" && s.kind !== "affichage");
  return (
    <>
      {c.role === "admin" && (
        <div className="mb-5 flex flex-wrap gap-2">
          <Link href="/admin/classes" className="btn-primary">Désigner des délégués</Link>
          <Link href="/admin/vie-ecole/idees" className="btn-secondary">Idées des délégués</Link>
        </div>
      )}
      {!byClass.length ? <Empty>{c.tr(manage ? "Aucun délégué désigné. Ouvrez une classe pour en choisir parmi les élèves." : "Les délégués de la classe n'ont pas encore été désignés.")}</Empty> : (
        <Stagger as="ul" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {byClass.map(([id, name]) => (
            <StaggerItem key={id} as="li" className="card">
              <div className="flex items-center justify-between gap-2"><h2 className="font-bold text-navy">{name}</h2>{manage && <Link href={`${manage}/${id}`} className="link text-sm">Ouvrir la classe</Link>}</div>
              <ul className="mt-3 space-y-2 text-sm">
                {rows.filter((r) => r.class_id === id).map((r) => <li key={r.student_id}><span className="font-semibold text-navy">{r.student_name}</span><span className="block text-slate-500">{r.title}</span></li>)}
              </ul>
            </StaggerItem>
          ))}
        </Stagger>
      )}
      {c.delegate && (
        <>
          <p className="mt-5"><Link href="/eleve/delegue" className="btn-secondary">Ouvrir le cahier de la classe</Link></p>
          {themes.length > 0 && <section id="proposer" className="card mt-6">
            <h2 className="flex items-center gap-2 font-semibold text-navy"><Lightbulb size={18} aria-hidden /> Proposer une idée à l&apos;établissement</h2>
            <Form action={proposeIdea} className="mt-4 grid gap-4 sm:grid-cols-2" resetOnSuccess>
              <Field name="title" label="Votre idée" required placeholder="ex. Tournoi de basket entre classes" />
              <Field name="section_id" label="Rubrique" required>
                <select id="f-section_id" name="section_id" className="input" defaultValue={themes[0].id}>{themes.map((s) => <option key={s.id} value={s.id}>{c.tr(s.title)}</option>)}</select>
              </Field>
              <Field name="description" label="Expliquez-la en quelques phrases" required className="sm:col-span-2"><textarea id="f-description" name="description" rows={4} className="input" /></Field>
              <Field name="date" label="Date souhaitée" type="date" hint="Obligatoire pour un événement." />
              <Field name="location" label="Lieu souhaité" />
              <div className="sm:col-span-2"><Submit className="btn-primary w-full sm:w-auto">Envoyer</Submit></div>
            </Form>
          </section>}
          {ideas.length > 0 && <>
            <h2 className="mt-6 mb-3 font-semibold text-navy">Mes idées</h2>
            <ul className="space-y-3">
              {ideas.map((i) => (
                <li key={i.id} className="card text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold text-navy">{i.title}</p><Badge tone={STATUS[i.status][0]}>{STATUS[i.status][1]}</Badge></div>
                  {i.reply && <p className="mt-2 text-slate-700">Réponse de l&apos;établissement : {i.reply}</p>}
                  {i.status === "proposee" && <div className="mt-3"><ConfirmAction action={deleteActivity} hidden={{ id: i.id }} label="Retirer mon idée" /></div>}
                </li>
              ))}
            </ul>
          </>}
        </>
      )}
    </>
  );
}

async function Board({ c }: { c: Ctx }) {
  const infos = await loadInfos(c.supabase, c.schoolId, 50);
  return (
    <>
      {c.role === "admin" && <p className="mb-5"><Link href="/admin/communication" className="btn-primary">Publier une annonce</Link></p>}
      {!infos.length ? <Empty>Aucune annonce publiée.</Empty> : (
        <Stagger as="ul" className="grid items-start gap-4 lg:grid-cols-2">
          {infos.map((i) => (
            <StaggerItem key={i.id} as="li" className="card">
              <h2 className="font-bold text-navy">{i.title}</h2>
              <p className="text-xs text-slate-500">{fmtDateTime(i.published_at)}{i.classes ? ` · ${i.classes.name}` : ""}</p>
              <p className="mt-2 text-sm whitespace-pre-line text-slate-700">{i.body}</p>
            </StaggerItem>
          ))}
        </Stagger>
      )}
    </>
  );
}

// ------------------------------------------------------------------ Idées des délégués (administration)
export async function LifeIdeas() {
  const c = await lifeContext("admin");
  const { data } = await c.supabase.from("life_activities").select(ACTIVITY + ", life_sections(title, kind)").eq("school_id", c.schoolId).not("proposed_by", "is", null).order("created_at", { ascending: false }).limit(100);
  const rows = (data ?? []) as unknown as (Activity & { life_sections: { title: string; kind: string } | null })[];
  const people = await loadPeople(c.supabase, rows.map((r) => r.proposed_by!));
  const sorted = [...rows.filter((r) => r.status === "proposee"), ...rows.filter((r) => r.status !== "proposee")];
  return (
    <>
      <PageHeader title="Idées des délégués" subtitle="Une idée acceptée est publiée aussitôt. Un événement accepté entre dans l'agenda, inscriptions ouvertes." />
      {!sorted.length ? <Empty>Aucune idée reçue pour le moment.</Empty> : (
        <ul className="grid items-start gap-4 lg:grid-cols-2">
          {sorted.map((i) => {
            const p = people.get(i.proposed_by!);
            return (
              <li key={i.id} className="card">
                <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="font-bold text-navy">{i.title}</h2><Badge tone={STATUS[i.status][0]}>{STATUS[i.status][1]}</Badge></div>
                <p className="mt-1 text-xs text-slate-500">{i.life_sections ? c.tr(i.life_sections.title) : ""}{p ? ` · ${p.name}${p.className ? `, ${p.className}` : ""}` : ""}</p>
                {i.description && <p className="mt-2 text-sm whitespace-pre-line text-slate-700">{i.description}</p>}
                {(i.starts_at || i.location) && <p className="mt-2 text-sm text-slate-600">{[i.starts_at && fmtWhen(i.starts_at), i.location].filter(Boolean).join(" · ")}</p>}
                {i.reply && <p className="mt-2 text-sm text-slate-600">Votre réponse : {i.reply}</p>}
                {i.status === "proposee" && (
                  <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
                    {([["1", "Accepter et publier", "btn-primary"], ["0", "Ne pas retenir", "btn-secondary"]] as const).map(([v, label, cls]) => (
                      <Form key={v} action={decideIdea} className="space-y-2">
                        <input type="hidden" name="id" value={i.id} /><input type="hidden" name="accept" value={v} />
                        <input name="reply" className="input" maxLength={500} aria-label={`Mot au délégué (${label})`} placeholder="Mot au délégué (facultatif)" />
                        <Submit className={cls + " w-full"}>{label}</Submit>
                      </Form>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
