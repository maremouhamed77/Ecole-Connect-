import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { PAYMENT_METHODS } from "@/lib/labels";
import { pdfResponse, pdfSchool, receiptPdf } from "@/lib/pdf";

/** Reçu PDF d'un paiement : visible par la direction et le responsable de l'élève (RLS). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s) redirect("/connexion");
  const { id } = await params;
  const { data: p } = /^[0-9a-f-]{36}$/i.test(id)
    ? await s.supabase.from("fee_payments").select("*, students(first_name, last_name, matricule), academic_years(label, is_current)").eq("id", id).maybeSingle()
    : { data: null };
  const school = p ? await pdfSchool(s.supabase, p.school_id) : null;
  if (!p || !school) return new Response("Reçu introuvable.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  // Le solde n'est connu que pour l'année en cours
  const { data: bal } = p.academic_years.is_current ? await s.supabase.rpc("student_balances", { p_school: p.school_id }).eq("student_id", p.student_id).maybeSingle() : { data: null };
  const b = bal as { class_name: string; total: number; paid: number } | null;
  return pdfResponse(await receiptPdf(school, {
    ...p, method: (PAYMENT_METHODS[p.method] ?? p.method).replace(" (saisie manuelle)", ""), student: `${p.students.last_name.toUpperCase()} ${p.students.first_name}`,
    matricule: p.students.matricule, className: b?.class_name ?? null, year: p.academic_years.label,
    balance: b ? { total: Number(b.total), paid: Number(b.paid) } : null,
  }), `recu-${p.receipt_no}.pdf`);
}
