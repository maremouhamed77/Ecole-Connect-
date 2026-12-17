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
