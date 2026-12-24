import "server-only";
import type { createClient } from "./supabase/server";

type DB = Awaited<ReturnType<typeof createClient>>;

/** Identifiant libre à partir d'une base (awa.diop, awa.diop2…). */
export async function freeUsername(db: DB, base: string): Promise<string> {
  let username = base.slice(0, 34);
  for (let i = 2; i < 50; i++) {
    const { data: taken } = await db.rpc("username_taken", { p_username: username });
    if (!taken) break;
    username = `${base.slice(0, 34)}${i}`;
  }
  return username;
}

/**
 * Crée (ou retrouve) le compte de connexion d'une personne de l'établissement, sans clé de service :
 * la base vérifie que l'appelant administre bien cet établissement.
 */
export async function createLogin(db: DB, schoolId: string, p: {
  email: string; password: string; fullName: string; username?: string | null; civility?: string | null;
}): Promise<{ userId: string; created: boolean } | { error: string }> {
  const { data, error } = await db.rpc("school_create_login", {
    p_school: schoolId, p_email: p.email, p_password: p.password, p_full_name: p.fullName,
    p_username: p.username ?? null, p_civility: p.civility ?? null,
  });
  if (error) return { error: error.message };
  const row = (Array.isArray(data) ? data[0] : data) as { user_id: string; created: boolean } | null;
  if (!row) return { error: "Création du compte impossible." };
  return { userId: row.user_id, created: row.created };
}

/** Identifiant à remettre à un membre du personnel (PROF-…, ADM-…), attribué par la base avec son accès à l'établissement. */
export async function staffLogin(db: DB, schoolId: string, userId: string, role: "admin" | "teacher"): Promise<string | null> {
  const { data } = await db.from("memberships").select("login_no").eq("school_id", schoolId).eq("user_id", userId).eq("role", role).maybeSingle();
  return (data?.login_no as string | null) ?? null;
}

/**
 * Identifiants des élèves et de leurs parents, construits par la base : ELV-0001-0457, ETU-L-0001-0457 (L, M, D ou F selon le
 * niveau de la classe) et PAR-0001-0457. Élève mineur sans demande d'un parent/tuteur : `student` est null.
 */
export async function familyLogins(db: DB, schoolId: string, students: string[]) {
  const { data } = await db.rpc("family_login_ids", { p_school: schoolId, p_students: students });
  return new Map(((data ?? []) as { student_id: string; student_no: string | null; parent_no: string }[]).map((x) => [x.student_id, { student: x.student_no, parent: x.parent_no }]));
}

/** Identifiant d'un parent : le numéro de n'importe lequel de ses enfants. */
export async function parentLogin(db: DB, schoolId: string, parentId: string): Promise<string | null> {
  const { data } = await db.from("student_parents").select("student_id, students!inner(status)").eq("parent_id", parentId).eq("students.status", "actif");
  const ids = await familyLogins(db, schoolId, (data ?? []).map((x) => x.student_id));
  return [...ids.values()].map((x) => x.parent).sort().join(" ou ") || null;
}
