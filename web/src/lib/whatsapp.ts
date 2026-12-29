import "server-only";
import { DEMO_BLOCKED, getSession, isDemoUser } from "@/lib/auth";
import { waPhone } from "@/lib/dossiers";
import { humanError } from "@/lib/format";
import { FEES_STAFF, OFFICE } from "@/lib/staff";

const UUID = /^[0-9a-f-]{36}$/i;
const none = (m: string, status = 400) => new Response(m, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

/** Note la relance (fonction `rpc` de la base) puis ouvre WhatsApp avec le message déjà écrit. C'est la personne qui l'envoie. */
export async function whatsappReminder(request: Request, rpc: "whatsapp_reminder" | "whatsapp_fee_reminder") {
  // Un formulaire d'un autre site ne doit pas pouvoir noter de relance
  const origin = request.headers.get("origin"), host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) return none("Accès refusé.", 403);
  const s = await getSession();
  const staff = rpc === "whatsapp_fee_reminder" ? FEES_STAFF : OFFICE;
  if (s?.active?.role !== "admin" || !s.active.staff_role || !staff.includes(s.active.staff_role)) return none("Accès refusé.", 403);
  if (await isDemoUser()) return none(DEMO_BLOCKED, 403); // numéros fictifs : ils peuvent appartenir à quelqu'un
  const f = await request.formData(), student = String(f.get("eleve") ?? ""), parent = String(f.get("parent") ?? "");
  if (!UUID.test(student) || (parent && !UUID.test(parent))) return none("Demande incomplète.");
  // Le numéro est vérifié avant de noter la relance
  const { data: p } = parent
    ? await s.supabase.from("parents").select("phone").eq("id", parent).eq("school_id", s.active.school_id).maybeSingle()
    : await s.supabase.from("students").select("phone").eq("id", student).eq("school_id", s.active.school_id).maybeSingle();
  const phone = waPhone(p?.phone);
  if (!phone) return none("Ce numéro de téléphone ne peut pas être utilisé sur WhatsApp. Corrigez-le dans la fiche, avec son indicatif.");
  const { data, error } = await s.supabase.rpc(rpc, { p_student: student, p_parent: parent || null });
  if (error) return none(humanError(error));
  return new Response(null, { status: 303, headers: { Location: `https://wa.me/${phone}?text=${encodeURIComponent((data as { text: string }).text)}` } });
}
