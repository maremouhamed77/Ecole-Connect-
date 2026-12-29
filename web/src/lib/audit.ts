// Libellés lisibles pour le journal d'activité
const ENTITY: Record<string, string> = {
  students: "Élève", student_medical: "Informations médicales", teachers: "Enseignant", parents: "Parent/Tuteur", student_access_requests: "Demande d'identifiant élève", classes: "Classe", subjects: "Matière",
  class_subjects: "Matière de classe", enrollments: "Inscription", memberships: "Accès utilisateur",
  schools: "Établissement", support_access_grants: "Accès support ÉcoleConnect",
  leads: "Demande commerciale", invoices: "Facture", support_tickets: "Ticket d'assistance", plans: "Formule",
  life_sections: "Rubrique de la vie de l'école", life_activities: "Fiche de la vie de l'école",
  required_documents: "Pièce demandée", teacher_surveys: "Évaluation des professeurs",
  teaching_records: "Heure de cours", teacher_statements: "État d'heures",
  bulletin_periods: "Bulletins de classe", fee_items: "Frais de scolarité", fee_adjustments: "Remise ou supplément", fee_payments: "Paiement reçu",
};
const ACTION: Record<string, string> = { INSERT: "Ajout", UPDATE: "Modification", DELETE: "Suppression" };

type Log = { action: string; entity: string; details: { apres?: Record<string, unknown>; avant?: Record<string, unknown> } | null };
export function describeLog(l: Log) {
  const row = l.details?.apres ?? l.details?.avant ?? {};
  const label =
    row.first_name ? `${row.first_name} ${row.last_name}` :
    row.requester ? String(row.requester) :
    row.name ? String(row.name) :
    row.school_name ? String(row.school_name) :
    row.receipt_no ? `reçu ${row.receipt_no}` :
    row.label ? String(row.label) :
    row.title ? String(row.title) :
    row.number ? String(row.number) :
    row.subject ? String(row.subject) :
    row.reason ? `motif : ${row.reason}` :
    row.role ? String(row.role) : "";
  let changes = "";
  if (l.action === "UPDATE" && l.details?.avant && l.details?.apres) {
    const keys = Object.keys(l.details.apres).filter(
      (k) => JSON.stringify(l.details!.apres![k]) !== JSON.stringify(l.details!.avant![k]),
    );
    changes = keys.join(", ");
  }
  return { what: `${ACTION[l.action] ?? l.action} · ${ENTITY[l.entity] ?? l.entity}`, label, changes };
}
