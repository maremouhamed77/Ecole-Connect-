export const DOC_KINDS: Record<string, { title: string; short: string; many: string }> = {
  certificat: { title: "Certificat de scolarité", short: "Certificat", many: "Certificats de scolarité" },
  attestation: { title: "Attestation d'inscription", short: "Attestation", many: "Attestations d'inscription" },
  carte: { title: "Carte d'élève", short: "Carte", many: "Cartes d'élève" },
};
export type DocData = {
  first_name: string; last_name: string; gender: "M" | "F" | null; birth_date: string | null; birth_place: string | null; matricule: string;
  class: string; year: string; year_end: string; enrolled_on: string; signatory_name: string | null; signatory_title: string | null;
};
export type IssuedDoc = { id: string; kind: string; number: string; data: DocData; issued_at: string };
