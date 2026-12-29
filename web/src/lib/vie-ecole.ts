import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TZ, todayDakar } from "./distance";

export type SectionKind = "evenements" | "delegues" | "affichage" | "activites" | "sortie" | "parrainage";
export type Section = { id: string; slug: string; kind: SectionKind; title: string; intro: string | null; icon: string; position: number; visible: boolean; audience: Audience[] };
export type Audience = "student" | "parent" | "teacher";
export type LifeFile = { id: string; activity_id: string | null; event_id: string | null; name: string; mime: string };
export type Activity = {
  id: string; section_id: string; class_id: string | null; title: string; description: string | null; contact: string | null; schedule: string | null;
  location: string | null; starts_at: string | null; signup_until: string | null; capacity: number | null;
  status: "proposee" | "publiee" | "refusee"; proposed_by: string | null; reply: string | null; classes: { name: string } | null;
};
export type LifeEvent = {
  id: string; class_id: string | null; title: string; description: string | null; starts_at: string; ends_at: string | null; location: string | null;
  signup_open: boolean; signup_until: string | null; capacity: number | null; classes: { name: string } | null;
};
export type SignupRole = "participant" | "parrain" | "filleul";
export type Signup = { id: string; activity_id: string | null; event_id: string | null; student_id: string; role: SignupRole; mentor_id: string | null };
export type Person = { id: string; name: string; className: string | null; matricule: string | null };
export type Delegate = { class_id: string; class_name: string; student_id: string; student_name: string; title: string };
export type Pair = { activity_id: string; student_id: string; side: "parrain" | "filleul"; partner: string; partner_class: string | null };

const SECTION = "id, slug, kind, title, intro, icon, position, visible, audience";
export const ACTIVITY = "id, section_id, class_id, title, description, contact, schedule, location, starts_at, signup_until, capacity, status, proposed_by, reply, classes(name)";
export const EVENT = "id, class_id, title, description, starts_at, ends_at, location, signup_open, signup_until, capacity, classes(name)";

export async function loadSections(db: SupabaseClient, schoolId: string, all = false) {
  let q = db.from("life_sections").select(SECTION).eq("school_id", schoolId).order("position").order("title");
  if (!all) q = q.eq("visible", true);
  return ((await q).data ?? []) as Section[];
}

/** Fiches publiées ; hors administration, celles dont la date est passée ne sont plus montrées. */
export async function loadActivities(db: SupabaseClient, schoolId: string, opts: { sectionId?: string; past?: boolean } = {}) {
  let q = db.from("life_activities").select(ACTIVITY).eq("school_id", schoolId).eq("status", "publiee").order("starts_at", { nullsFirst: false }).order("title").limit(200);
  if (opts.sectionId) q = q.eq("section_id", opts.sectionId);
  if (!opts.past) q = q.or(`starts_at.is.null,starts_at.gte.${todayDakar()}T00:00:00Z`);
  return ((await q).data ?? []) as unknown as Activity[];
}
export async function loadLifeEvents(db: SupabaseClient, schoolId: string, limit = 100) {
  const { data } = await db.from("school_events").select(EVENT).eq("school_id", schoolId).gte("starts_at", `${todayDakar()}T00:00:00Z`).order("starts_at").limit(limit);
  return (data ?? []) as unknown as LifeEvent[];
}
export async function loadFiles(db: SupabaseClient, schoolId: string, column: "activity_id" | "event_id", ids: string[]) {
  if (!ids.length) return [];
  const { data } = await db.from("life_files").select("id, activity_id, event_id, name, mime").eq("school_id", schoolId).in(column, ids).order("created_at");
  return (data ?? []) as LifeFile[];
}
export async function loadCounts(db: SupabaseClient, schoolId: string) {
  const { data } = await db.rpc("life_counts", { p_school: schoolId });
  return new Map(((data ?? []) as { target: string; n: number }[]).map((r) => [r.target, r.n]));
}

/** Noms et classes des élèves inscrits (administration : la base ne rend rien aux autres). */
export async function loadPeople(db: SupabaseClient, ids: string[]) {
  const people = new Map<string, Person>();
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 100) {
    const { data } = await db.from("students").select("id, first_name, last_name, matricule, enrollments(status, classes(name), academic_years(is_current))").in("id", unique.slice(i, i + 100));
    type Row = { id: string; first_name: string; last_name: string; matricule: string | null; enrollments: { status: string; classes: { name: string } | null; academic_years: { is_current: boolean } | null }[] };
    for (const s of (data ?? []) as unknown as Row[]) {
      const cls = s.enrollments.find((e) => e.status === "actif" && e.academic_years?.is_current)?.classes?.name ?? null;
      people.set(s.id, { id: s.id, name: `${s.last_name.toUpperCase()} ${s.first_name}`, className: cls, matricule: s.matricule });
    }
  }
  return people;
}

export const fmtWhen = (iso: string) => {
  const d = new Date(iso);
  const day = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });
  return `${day} à ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).replace(":", "h")}`;
};
export const fmtLimit = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
