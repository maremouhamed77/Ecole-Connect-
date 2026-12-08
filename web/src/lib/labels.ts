export const LEAD_STATUS: Record<string, { label: string; tone: "sky" | "amber" | "green" | "red" | "slate" }> = {
  nouvelle: { label: "Nouvelle demande", tone: "sky" },
  en_attente: { label: "En attente de validation", tone: "amber" },
  demo_programmee: { label: "Démonstration programmée", tone: "amber" },
  convertie: { label: "Établissement créé", tone: "green" },
  refusee: { label: "Refusée / sans suite", tone: "slate" },
};
export const LEAD_KIND: Record<string, string> = { demo: "Démonstration", inscription: "Inscription", devis: "Devis", contact: "Contact" };
export const SCHOOL_STATUS: Record<string, { label: string; tone: "sky" | "amber" | "green" | "red" | "slate" }> = {
  essai: { label: "Essai gratuit", tone: "amber" }, actif: { label: "Abonné actif", tone: "green" },
  expire: { label: "Abonnement expiré", tone: "red" }, suspendu: { label: "Suspendu", tone: "slate" },
};
export const INVOICE_STATUS: Record<string, { label: string; tone: "amber" | "green" | "slate" }> = {
  a_payer: { label: "À payer", tone: "amber" }, payee: { label: "Payée", tone: "green" }, annulee: { label: "Annulée", tone: "slate" },
};
export const PAYMENT_METHODS: Record<string, string> = {
  virement: "Virement", especes: "Espèces", cheque: "Chèque", wave: "Wave (saisie manuelle)", orange_money: "Orange Money (saisie manuelle)", autre: "Autre",
};
