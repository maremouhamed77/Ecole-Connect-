import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { CONTEXT_COOKIE } from "./supabase/cookies";
import { OFFICE, type StaffRole } from "./staff";

export type Role = "admin" | "teacher" | "parent" | "student";
export type Membership = {
  school_id: string;
  school_name: string;
  school_code: string;
  status: "essai" | "actif" | "expire" | "suspendu";
  logo_url: string | null;
  role: Role;
  staff_title: string | null;
  /** Niveau d'accès dans l'équipe, seulement pour le rôle « admin ». */
  staff_role: StaffRole | null;
  brand_primary: string;
  brand_secondary: string;
  logo_version: number | null;
  school_type: string | null;
};

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Administration",
  teacher: "Enseignant",
  parent: "Parent",
  student: "Élève",
};
export const ROLE_HOME: Record<Role, string> = {
  admin: "/admin",
  teacher: "/enseignant",
  parent: "/parent",
  student: "/eleve",
};

/** Session de l'utilisateur, vérifiée auprès du serveur d'authentification. */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const [{ data: profile }, { data: memberships }, staff] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", data.user.id).single(),
    supabase.rpc("my_schools"),
    supabase.from("memberships").select("school_id, staff_role").eq("user_id", data.user.id).eq("role", "admin"),
  ]);
  const ctx = (await cookies()).get(CONTEXT_COOKIE)?.value;
  if (staff.error) throw new Error("Lecture des accès impossible");
  const staffRole = new Map(staff.data.map((m) => [m.school_id, m.staff_role as StaffRole]));
  const list = ((memberships ?? []) as Membership[]).map((m) => ({ ...m, staff_role: m.role === "admin" ? staffRole.get(m.school_id) ?? null : null }));
  const active =
    list.find((m) => `${m.school_id}:${m.role}` === ctx) ?? (list.length === 1 ? list[0] : null);
  return {
    supabase,
    user: data.user,
    profile: profile as { id: string; full_name: string; username: string | null; phone: string | null; is_super_admin: boolean; civility: "M" | "Mme" | null },
    memberships: list,
    active,
  };
});

/** Page d'accueil selon le profil. */
export async function homeFor(): Promise<string> {
  const s = await getSession();
  if (!s) return "/connexion";
  if (s.active) return s.active.status === "suspendu" ? "/suspendu" : ROLE_HOME[s.active.role];
  if (s.memberships.length > 1) return "/choisir-espace";
  if (s.profile?.is_super_admin) return "/super-admin";
  if (s.user.user_metadata?.pending_school) return "/bienvenue";
  return "/sans-acces";
}

/**
 * Garde d'accès d'un espace : redirige si le rôle ne correspond pas.
 * Dans l'espace Administration, une page est réservée à la direction et à l'administration
 * tant qu'elle ne nomme pas d'autres membres de l'équipe.
 */
export async function requireRole(role: Role, staff: StaffRole[] = OFFICE) {
  const s = await openSpace(role);
  if (role === "admin" && !(s.active.staff_role && staff.includes(s.active.staff_role))) redirect(s.active.staff_role ? "/admin" : "/sans-acces");
  return s;
}

async function openSpace(role: Role) {
  const s = await getSession();
  if (!s) redirect("/connexion");
  if (!s.active || s.active.role !== role) {
    const match = s.memberships.filter((m) => m.role === role);
    if (match.length !== 1) redirect(await homeFor());
    // un seul espace de ce rôle : on l'active implicitement
    return { ...s, active: match[0], schoolId: match[0].school_id };
  }
  if (s.active.status === "suspendu") redirect("/suspendu");
  return { ...s, active: s.active, schoolId: s.active.school_id };
}

export async function requireSuperAdmin() {
  const s = await getSession();
  if (!s) redirect("/connexion");
  if (!s.profile?.is_super_admin) redirect(await homeFor());
  return s;
}

export type ActionState = {
  ok?: boolean;
  error?: string;
  message?: string;
  fields?: Record<string, string>;
  // valeur sensible à afficher une seule fois (mot de passe provisoire)
  secret?: string;
};

/** Comptes de la démonstration publique : partagés par tous les visiteurs, donc rien de personnel ni de durable. */
export const DEMO_DOMAIN = "@demo.ecoleconnect.test";
export const DEMO_BLOCKED = "Action désactivée dans la démonstration publique (comptes partagés). Elle fonctionne normalement dans votre établissement.";
export async function isDemoUser(): Promise<boolean> {
  const s = await getSession();
  return !!s?.user.email?.endsWith(DEMO_DOMAIN);
}
