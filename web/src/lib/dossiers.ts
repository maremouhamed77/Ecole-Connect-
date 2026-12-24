import type { SupabaseClient } from "@supabase/supabase-js";

// Dossiers des élèves : pièces demandées par l'école et ce qui manque (document_overview, my_documents).
export type Contact = { parent_id: string | null; name: string; phone: string | null; relationship: string; account: boolean };
export type Dossier = {
  student_id: string; first_name: string; last_name: string; matricule: string; class_id: string; class_name: string;
  required: number; missing_count: number; missing: { id: string; label: string }[]; contacts: Contact[];
  reminders: number; last_reminder: string | null; last_channel: Channel | null;
};
export type Channel = "message" | "whatsapp";
export type DocStatus = "recu" | "dispense" | "manquant";
export type DocLine = { student_id: string; document_id: string; label: string; detail: string | null; status: DocStatus; recorded_at: string | null; recorded_name: string | null };
export type FamilyDoc = DocLine & { school_id: string; deadline: string | null };
export type RequiredDoc = { id: string; label: string; detail: string | null; level_id: string | null; new_only: boolean; yearly: boolean; active: boolean };

export const CHANNEL_LABEL: Record<Channel, string> = { message: "par message", whatsapp: "sur WhatsApp" };

/** Propositions de départ : rien n'est demandé tant que l'école n'a pas choisi. */
export const SUGGESTIONS: { label: string; detail?: string; new_only?: boolean; yearly?: boolean; adult?: boolean }[] = [
  { label: "Extrait de naissance" },
  { label: "Photos d'identité", yearly: true },
  { label: "Certificat de scolarité de l'ancien établissement", new_only: true },
  { label: "Bulletins de l'année précédente", new_only: true },
  { label: "Photocopie de la pièce d'identité du parent/tuteur", adult: false },
  { label: "Photocopie de la pièce d'identité", adult: true },
  { label: "Photocopie du diplôme du baccalauréat", adult: true },
  { label: "Carnet de vaccination", adult: false },
  { label: "Règlement intérieur signé", yearly: true },
];

/** Tous les dossiers de l'année : l'API renvoie 1 000 lignes au plus par appel. */
export async function loadDossiers(supabase: SupabaseClient, schoolId: string): Promise<Dossier[]> {
  const out: Dossier[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.rpc("document_overview", { p_school: schoolId }).range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as Dossier[]));
    if ((data ?? []).length < 1000) return out;
  }
}

/** Numéro au format attendu par WhatsApp (indicatif sans +), ou null s'il est inutilisable. Neuf chiffres = Sénégal. */
export function waPhone(phone: string | null | undefined): string | null {
  const d = (phone ?? "").replace(/\D/g, "").replace(/^00/, "");
  if (d.length === 9) return /^7/.test(d) ? "221" + d : null;
  return d.length >= 10 && d.length <= 15 && !d.startsWith("0") ? d : null;
}
