// Messagerie. Parents : l'administration seule. Élèves : l'administration et leurs enseignants.
// Enseignants : l'administration, leurs collègues et leurs élèves, jamais les parents. La base applique les mêmes règles
// (message_recipients, open_conversation).
export type Side = "famille" | "eleve" | "administration" | "enseignant";
export type Space = "admin" | "enseignant" | "parent" | "eleve";
export const SPACE: Record<Space, { role: "admin" | "teacher" | "parent" | "student"; side: Side; base: string }> = {
  admin: { role: "admin", side: "administration", base: "/admin/messages" },
  enseignant: { role: "teacher", side: "enseignant", base: "/enseignant/messages" },
  parent: { role: "parent", side: "famille", base: "/parent/messages" },
  eleve: { role: "student", side: "eleve", base: "/eleve/messages" },
};
export type Conversation = { id: string; subject: string; student_name: string | null; other_name: string; last_message_at: string; excerpt: string | null; unread: number };
export type Message = { id: string; sender_id: string | null; sender_side: "famille" | "ecole"; sender_name: string; body: string; created_at: string };
export type Recipient = { value: string; name: string; detail: string | null };
export type Report = { id: string; subject: string; student_name: string; teacher_name: string; reporter_role: "eleve" | "enseignant"; reason: string | null; reported_at: string };
