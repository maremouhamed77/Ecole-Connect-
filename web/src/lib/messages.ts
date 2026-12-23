// Messagerie : une conversation relie un responsable à l'administration ou à un enseignant.
export type Side = "famille" | "administration" | "enseignant";
export type Space = "admin" | "enseignant" | "parent" | "eleve";
export const SPACE: Record<Space, { role: "admin" | "teacher" | "parent" | "student"; side: Side; base: string }> = {
  admin: { role: "admin", side: "administration", base: "/admin/messages" },
  enseignant: { role: "teacher", side: "enseignant", base: "/enseignant/messages" },
  parent: { role: "parent", side: "famille", base: "/parent/messages" },
  eleve: { role: "student", side: "famille", base: "/eleve/messages" },
};
export type Conversation = { id: string; subject: string; student_name: string; other_name: string; last_message_at: string; excerpt: string | null; unread: number };
export type Message = { id: string; sender_id: string | null; sender_side: "famille" | "ecole"; sender_name: string; body: string; created_at: string };
