/** Niveaux d'accès de l'équipe de l'établissement. La base applique les mêmes règles (RLS) : ici, on adapte les écrans. */
export type StaffRole = "direction" | "administration" | "surveillant" | "comptable";

export const STAFF_ROLES: { key: StaffRole; label: string; can: string }[] = [
  { key: "direction", label: "Direction", can: "Accès complet : gère aussi l'équipe et les suppressions définitives." },
  { key: "administration", label: "Administration scolaire", can: "Élèves, classes, notes, bulletins, absences, messages et frais." },
  { key: "surveillant", label: "Surveillance", can: "Absences et retards. Consulte les élèves, leurs familles, les notes médicales et les emplois du temps." },
  { key: "comptable", label: "Comptabilité", can: "Frais, paiements, reçus et factures. Consulte les élèves et leurs familles." },
];
export const STAFF_LABEL = Object.fromEntries(STAFF_ROLES.map((r) => [r.key, r.label])) as Record<StaffRole, string>;
export const isStaffRole = (v: unknown): v is StaffRole => STAFF_ROLES.some((r) => r.key === v);

export const OFFICE: StaffRole[] = ["direction", "administration"];
export const ALL_STAFF: StaffRole[] = [...OFFICE, "surveillant", "comptable"];
export const ATTENDANCE_STAFF: StaffRole[] = [...OFFICE, "surveillant"];
export const FEES_STAFF: StaffRole[] = [...OFFICE, "comptable"];

/** Pages ouvertes à d'autres que la direction et l'administration ; toute page absente d'ici leur reste réservée. */
const PAGES: Record<string, StaffRole[]> = {
  "/admin": ALL_STAFF,
  "/admin/eleves": ALL_STAFF,
  "/admin/absences": ATTENDANCE_STAFF,
  "/admin/emplois-du-temps": ATTENDANCE_STAFF,
  "/admin/finances": FEES_STAFF,
  "/admin/abonnement": FEES_STAFF,
  "/admin/utilisateurs": ["direction"],
};
export const canOpen = (href: string, role: StaffRole) => (PAGES[href] ?? OFFICE).includes(role);
