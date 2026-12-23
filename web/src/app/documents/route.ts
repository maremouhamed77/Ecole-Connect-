import { getSession } from "@/lib/auth";
import { DOC_KINDS } from "@/lib/documents";
import { humanError } from "@/lib/format";

const UUID = /^[0-9a-f-]{36}$/i;
const none = (m: string, status = 400) => new Response(m, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

/** Édite les documents (numéro, registre) puis ouvre le PDF. La base vérifie que la personne administre l'école. */
export async function POST(request: Request) {
  // Un formulaire d'un autre site ne doit pas pouvoir éditer de documents
  const origin = request.headers.get("origin"), host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) return none("Accès refusé.", 403);
  const s = await getSession();
  if (!s?.active || s.active.role !== "admin") return none("Accès refusé.", 403);
  const f = await request.formData();
  const kind = String(f.get("type") ?? ""), students = [...new Set(String(f.get("eleves") ?? "").split(","))];
  if (!(kind in DOC_KINDS) || !students.every((x) => UUID.test(x))) return none("Demande incomplète.");
  const { data, error } = await s.supabase.rpc("issue_documents", { p_school: s.active.school_id, p_kind: kind, p_students: students });
  if (error) return none(humanError(error));
  return new Response(null, { status: 303, headers: { Location: `/documents/${data}` } });
}
