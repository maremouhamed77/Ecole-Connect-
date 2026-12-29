import "server-only";
import type { getSession, Role } from "./auth";
import type { Side } from "./messages";

type S = NonNullable<Awaited<ReturnType<typeof getSession>>>;

/** Couleur de chaque espace (l'étudiant d'après le bac a la sienne) : la même que sa tuile sur l'accueil du site. */
export const SPACE_THEME: Record<Role | "super" | "adult", { from: string; to: string; label: string }> = {
  parent: { from: "#2563EB", to: "#7C5CFF", label: "Espace parent/tuteur" },
  student: { from: "#19C3B1", to: "#2563EB", label: "Espace élève" },
  adult: { from: "#B45309", to: "#F59E0B", label: "Espace étudiant" },
  teacher: { from: "#059669", to: "#19C3B1", label: "Espace enseignant" },
  admin: { from: "#E11D2E", to: "#F97316", label: "Espace administration" },
  super: { from: "#E11D2E", to: "#2563EB", label: "Plateforme" },
};

/**
 * Pastilles « nouveau » sur les boutons : nombres réels lus dans la base (les règles d'accès
 * limitent déjà chaque requête à ce que la personne a le droit de voir).
 */
export async function spaceBadges(s: S, space: Role | "super", schoolId: string | null): Promise<Record<string, number>> {
  if (!schoolId || space === "super") return {};
  const db = s.supabase;
  const week = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const now = new Date().toISOString();
  const n = (r: { count: number | null }) => r.count ?? 0;
  const unread = async (side: Side) => {
    const { data } = await db.rpc("my_conversations", { p_school: schoolId, p_side: side }).select("unread").gt("unread", 0);
    return ((data ?? []) as { unread: number }[]).reduce((t, c) => t + Number(c.unread), 0);
  };
  try {
    if (space === "parent" || space === "student") {
      const base = space === "parent" ? "/parent" : "/eleve";
      const [abs, notes, works, msgs] = await Promise.all([
        db.from("attendance").select("id", { count: "exact", head: true }).eq("school_id", schoolId).eq("kind", "absence").eq("justified", false).is("family_reason", null),
        db.from("grades").select("id, evaluations!inner(eval_date)", { count: "exact", head: true }).eq("school_id", schoolId).eq("status", "note").gte("evaluations.eval_date", week),
        db.from("assignments").select("id", { count: "exact", head: true }).eq("school_id", schoolId).eq("kind", "devoir").gte("due_at", now),
        unread(space === "parent" ? "famille" : "eleve"),
      ]);
      return { [`${base}/vie-scolaire`]: n(abs), [`${base}/notes`]: n(notes), [`${base}/travail-a-distance`]: n(works), [`${base}/messages`]: msgs };
    }
    if (space === "teacher") {
      const { data: me } = await db.from("teachers").select("id").eq("school_id", schoolId).eq("user_id", s.user.id).maybeSingle();
      if (!me) return {};
      const msgs = unread("enseignant");
      const r = await db.from("submissions").select("id, assignments!inner(teacher_id)", { count: "exact", head: true })
        .eq("school_id", schoolId).is("feedback", null).eq("assignments.teacher_id", me.id);
      return { "/enseignant/travail-a-distance": n(r), "/enseignant/messages": await msgs };
    }
    const msgs = unread("administration");
    const [r, ideas, reports] = await Promise.all([
      db.from("attendance").select("id", { count: "exact", head: true }).eq("school_id", schoolId).eq("justified", false).not("family_reason", "is", null),
      db.from("life_activities").select("id", { count: "exact", head: true }).eq("school_id", schoolId).eq("status", "proposee"),
      db.rpc("reported_conversations", { p_school: schoolId }),
    ]);
    return { "/admin/absences": n(r), "/admin/vie-ecole": n(ideas), "/admin/messages": (await msgs) + ((reports.data as unknown[] | null)?.length ?? 0) };
  } catch {
    return {};
  }
}
