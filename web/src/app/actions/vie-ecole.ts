"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DEMO_BLOCKED, getSession, isDemoUser, requireRole, type ActionState } from "@/lib/auth";
import { toIso } from "@/lib/distance";
import { humanError, str } from "@/lib/format";
import { isAdultSchool } from "@/lib/terms";

const EXPIRED: ActionState = { error: "Session expirée, reconnectez-vous." };
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const fail = (fields: Record<string, string>): ActionState => ({ error: "Veuillez compléter le formulaire.", fields });
const refresh = () => revalidatePath("/", "layout");
const BUCKET = "vie-ecole";
const LIMITS: [string, number][] = [["description", 2000], ["contact", 120], ["schedule", 120], ["location", 120]];

function content(f: FormData) {
  const fields: Record<string, string> = {};
  const title = str(f, "title");
  if (!title || title.length < 3 || title.length > 150) fields.title = "Indiquez un titre (de 3 à 150 caractères).";
  for (const [k, max] of LIMITS) if ((str(f, k) ?? "").length > max) fields[k] = `Texte trop long (${max} caractères au plus).`;
  const startsAt = toIso(str(f, "date"), str(f, "starts") ?? "08:00");
  return { fields, title, startsAt };
}

/** Inscription ou désinscription d'un élève (la base vérifie les droits, les places et les dates). */
export async function participate(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await getSession();
  if (!s) return EXPIRED;
  const join = str(f, "join") === "1";
  const { error } = await s.supabase.rpc("set_participation", {
    p_activity: str(f, "activity_id"), p_event: str(f, "event_id"), p_student: str(f, "student_id"), p_join: join, p_role: str(f, "role") ?? "participant",
  });
  if (error) return { error: humanError(error) };
  refresh();
  return { ok: true, message: join ? "Inscription enregistrée." : "Inscription annulée." };
}

/** Publier ou modifier une fiche ou un événement (administration). */
export async function saveLife(_: ActionState, f: FormData): Promise<ActionState> {
  const ctx = await requireRole("admin");
  const id = str(f, "id"), sectionId = str(f, "section_id");
  const { data: section } = await ctx.supabase.from("life_sections").select("slug, kind").eq("id", sectionId ?? "").eq("school_id", ctx.schoolId).maybeSingle();
  if (!section) return { error: "Rubrique introuvable." };
  const isEvent = section.kind === "evenements";
  const { fields, title, startsAt } = content(f);
  if (isEvent && !startsAt) fields.date = "Indiquez la date.";
  const until = str(f, "signup_until"), cap = str(f, "capacity");
  if (until && !DATE_RE.test(until)) fields.signup_until = "Date non valide.";
  if (cap && !(Number.isInteger(Number(cap)) && Number(cap) >= 1 && Number(cap) <= 5000)) fields.capacity = "Indiquez un nombre entre 1 et 5 000.";
  if (Object.keys(fields).length) return fail(fields);
  const common = {
    school_id: ctx.schoolId, title, description: str(f, "description"), location: str(f, "location"), class_id: str(f, "class_id"),
    starts_at: startsAt, signup_until: until, capacity: cap ? Number(cap) : null,
  };
  const table = isEvent ? "school_events" : "life_activities";
  let row: Record<string, unknown> = isEvent
    ? { ...common, signup_open: str(f, "signup_open") === "1" }
    : { ...common, section_id: sectionId, contact: str(f, "contact"), schedule: str(f, "schedule") };
  if (id && isEvent) {
    // La durée de l'événement est conservée quand on déplace son début
    const { data: old } = await ctx.supabase.from("school_events").select("starts_at, ends_at").eq("id", id).eq("school_id", ctx.schoolId).maybeSingle();
    if (old?.ends_at) row = { ...row, ends_at: new Date(Date.parse(startsAt!) + Date.parse(old.ends_at) - Date.parse(old.starts_at)).toISOString() };
  }
  const { data, error } = id
    ? await ctx.supabase.from(table).update(row).eq("id", id).eq("school_id", ctx.schoolId).select("id")
    : await ctx.supabase.from(table).insert({ ...row, created_by: ctx.user.id }).select("id");
  if (error) return { error: humanError(error) };
  if (!data?.length) return { error: "Vous n'avez pas les droits pour cette action." };
  refresh();
  if (id) redirect(`/admin/vie-ecole/${section.slug}`);
  return { ok: true, message: "Publié." };
}

async function erase(table: string, f: FormData, message: string): Promise<ActionState> {
  const s = await getSession();
  if (!s) return EXPIRED;
  const id = str(f, "id") ?? "";
  const column = { life_activities: "activity_id", school_events: "event_id", life_files: "id" }[table];
  const { data: files } = column ? await s.supabase.from("life_files").select("path").eq(column, id) : { data: null };
  // Les fichiers partent avant la fiche ; un visiteur sans droit n'en efface aucun (règles du stockage)
  if (files?.length) await s.supabase.storage.from(BUCKET).remove(files.map((x) => x.path));
  const { error, count } = await s.supabase.from(table).delete({ count: "exact" }).eq("id", id);
  if (error) return { error: table === "life_sections" && error.code === "23503" ? "Cette rubrique contient des fiches : supprimez-les d'abord, ou masquez la rubrique." : humanError(error) };
  if (!count) return { error: "Vous n'avez pas les droits pour cette action." };
  refresh();
  return { ok: true, message };
}
export async function deleteActivity(_: ActionState, f: FormData) { return erase("life_activities", f, "Supprimé."); }
export async function deleteLifeEvent(_: ActionState, f: FormData) { return erase("school_events", f, "Supprimé."); }
export async function deleteSection(_: ActionState, f: FormData) { return erase("life_sections", f, "Rubrique supprimée."); }
export async function removeSignup(_: ActionState, f: FormData) { return erase("life_signups", f, "Inscription retirée."); }

export async function deleteFile(_: ActionState, f: FormData) { return erase("life_files", f, "Fichier supprimé."); }

// ------------------------------------------------------------------ Photos et documents (le fichier va directement au stockage)
const MIMES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
const MAX = 10 * 1024 * 1024;
export async function prepareFile(mime: string, size: number): Promise<{ error?: string; url?: string; path?: string }> {
  const ctx = await requireRole("admin");
  if (await isDemoUser()) return { error: DEMO_BLOCKED };
  if (!MIMES[mime]) return { error: "Choisissez une photo (JPG, PNG, WebP) ou un document PDF." };
  if (!(size > 0 && size <= MAX)) return { error: "Fichier trop lourd : 10 Mo au plus." };
  const { data, error } = await ctx.supabase.storage.from(BUCKET).createSignedUploadUrl(`${ctx.schoolId}/${crypto.randomUUID()}.${MIMES[mime]}`);
  if (error) return { error: "L'envoi n'a pas pu commencer. Réessayez." };
  return { url: data.signedUrl, path: data.path };
}
export async function attachFile(target: { activity_id?: string; event_id?: string }, file: { path: string; name: string; mime: string; size: number }): Promise<{ error?: string }> {
  const ctx = await requireRole("admin");
  const { error } = await ctx.supabase.from("life_files").insert({
    school_id: ctx.schoolId, activity_id: target.activity_id ?? null, event_id: target.event_id ?? null,
    path: String(file.path), name: String(file.name).slice(0, 150) || "Fichier", mime: file.mime, size: Math.round(file.size), created_by: ctx.user.id,
  });
  if (error) { await ctx.supabase.storage.from(BUCKET).remove([String(file.path)]); return { error: humanError(error) }; }
  refresh();
  return {};
}

/** Former un binôme de parrainage (administration). */
export async function pairMentor(_: ActionState, f: FormData): Promise<ActionState> {
  const ctx = await requireRole("admin");
  const { data, error } = await ctx.supabase.from("life_signups").update({ mentor_id: str(f, "mentor_id") }).eq("id", str(f, "id") ?? "").eq("role", "filleul").select("id");
  if (error) return { error: humanError(error) };
  if (!data?.length) return { error: "Inscription introuvable." };
  refresh();
  return { ok: true, message: "Enregistré." };
}

/** Un délégué propose une idée à l'établissement. */
export async function proposeIdea(_: ActionState, f: FormData): Promise<ActionState> {
  const ctx = await requireRole("student");
  const { fields, title, startsAt } = content(f);
  const sectionId = str(f, "section_id");
  const { data: section } = await ctx.supabase.from("life_sections").select("kind").eq("id", sectionId ?? "").maybeSingle();
  if (!section) fields.section_id = "Choisissez une rubrique.";
  if (section?.kind === "evenements" && !startsAt) fields.date = "Un événement a besoin d'une date.";
  if (startsAt && Date.parse(startsAt) < Date.now()) fields.date = "Choisissez une date à venir.";
  if (!str(f, "description")) fields.description = "Expliquez votre idée en quelques phrases.";
  if (Object.keys(fields).length) return fail(fields);
  const { data: me } = await ctx.supabase.from("students").select("id").eq("school_id", ctx.schoolId).eq("user_id", ctx.user.id).maybeSingle();
  if (!me) return { error: "Votre dossier d'élève n'est pas relié à votre compte." };
  const { error } = await ctx.supabase.from("life_activities").insert({
    school_id: ctx.schoolId, section_id: sectionId, title, description: str(f, "description"), location: str(f, "location"),
    starts_at: startsAt, status: "proposee", proposed_by: me.id, created_by: ctx.user.id,
  });
  if (error) return { error: error.code === "42501" ? "Seuls les délégués de classe peuvent proposer une idée." : humanError(error) };
  refresh();
  return { ok: true, message: "Idée envoyée à l'établissement. Sa réponse s'affichera ici." };
}

/** Réponse de l'établissement à une idée. */
export async function decideIdea(_: ActionState, f: FormData): Promise<ActionState> {
  const ctx = await requireRole("admin");
  const accept = str(f, "accept") === "1", reply = str(f, "reply");
  if ((reply ?? "").length > 500) return { error: "Réponse trop longue (500 caractères au plus)." };
  const { error } = await ctx.supabase.rpc("decide_idea", { p_id: str(f, "id"), p_accept: accept, p_reply: reply });
  if (error) return { error: humanError(error) };
  refresh();
  return { ok: true, message: accept ? "Idée acceptée et publiée." : "Réponse envoyée." };
}

// ------------------------------------------------------------------ Rubriques de l'établissement
const KINDS = ["activites", "sortie", "parrainage"];
export async function saveSection(_: ActionState, f: FormData): Promise<ActionState> {
  const ctx = await requireRole("admin");
  const id = str(f, "id"), title = str(f, "title"), intro = str(f, "intro"), icon = str(f, "icon") ?? "etoile";
  const { data: old } = id ? await ctx.supabase.from("life_sections").select("kind").eq("id", id).eq("school_id", ctx.schoolId).maybeSingle() : { data: null };
  const kind = (old?.kind as string | undefined) ?? str(f, "kind") ?? "activites", adult = isAdultSchool(ctx.active.school_type);
  const audience = f.getAll("audience").filter((a) => ["student", "parent", "teacher"].includes(String(a)) && !(adult && a === "parent"));
  const fields: Record<string, string> = {};
  if (!title || title.length < 3 || title.length > 60) fields.title = "Indiquez un nom (de 3 à 60 caractères).";
  if ((intro ?? "").length > 300) fields.intro = "Texte trop long (300 caractères au plus).";
  if (!audience.length) fields.audience = "Choisissez au moins un public.";
  if (kind === "sortie" && !adult && !audience.includes("parent")) fields.audience = "Les parents/tuteurs doivent voir cette rubrique : ce sont eux qui inscrivent.";
  if (!id && !KINDS.includes(kind)) fields.kind = "Choisissez le fonctionnement.";
  if (Object.keys(fields).length) return fail(fields);
  if (id) {
    const { data, error } = await ctx.supabase.from("life_sections").update({ title, intro, icon, audience }).eq("id", id).eq("school_id", ctx.schoolId).select("id");
    if (error) return { error: humanError(error) };
    if (!data?.length) return { error: "Rubrique introuvable." };
    refresh();
    redirect("/admin/vie-ecole/rubriques");
  }
  const base = title!.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 45) || "rubrique";
  const { data: last } = await ctx.supabase.from("life_sections").select("position").eq("school_id", ctx.schoolId).order("position", { ascending: false }).limit(1).maybeSingle();
  // Le suffixe évite tout doublon, et l'adresse « rubriques » qui sert à la gestion
  const { error } = await ctx.supabase.from("life_sections").insert({
    school_id: ctx.schoolId, slug: `${base}-${Date.now().toString(36).slice(-5)}`, kind, title, intro, icon, audience, position: (last?.position ?? 0) + 10,
  });
  if (error) return { error: humanError(error) };
  refresh();
  return { ok: true, message: "Rubrique ajoutée." };
}

export async function toggleSection(_: ActionState, f: FormData): Promise<ActionState> {
  const ctx = await requireRole("admin");
  const { error } = await ctx.supabase.from("life_sections").update({ visible: str(f, "visible") === "1" }).eq("id", str(f, "id") ?? "").eq("school_id", ctx.schoolId);
  if (error) return { error: humanError(error) };
  refresh();
  return { ok: true };
}

export async function moveSection(_: ActionState, f: FormData): Promise<ActionState> {
  const ctx = await requireRole("admin");
  const { data } = await ctx.supabase.from("life_sections").select("id, position").eq("school_id", ctx.schoolId).order("position").order("title");
  const list = data ?? [];
  const from = list.findIndex((x) => x.id === str(f, "id")), to = from + (str(f, "dir") === "up" ? -1 : 1);
  if (from < 0 || to < 0 || to >= list.length) return { ok: true };
  [list[from], list[to]] = [list[to], list[from]];
  for (const [i, x] of list.entries()) {
    if (x.position === (i + 1) * 10) continue;
    const { error } = await ctx.supabase.from("life_sections").update({ position: (i + 1) * 10 }).eq("id", x.id);
    if (error) return { error: humanError(error) };
  }
  refresh();
  return { ok: true };
}
