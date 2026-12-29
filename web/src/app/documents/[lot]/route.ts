import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import type { IssuedDoc } from "@/lib/documents";
import { pdfResponse, pdfSchool } from "@/lib/pdf";
import { documentsPdf } from "@/lib/pdf-admin";

/** PDF d'un lot de documents (?n=… : un seul). Lisible par l'administration de l'école uniquement (RLS). */
export async function GET(request: Request, { params }: { params: Promise<{ lot: string }> }) {
  const s = await getSession();
  if (!s) redirect("/");
  const { lot } = await params, n = new URL(request.url).searchParams.get("n");
  let q = s.supabase.from("issued_documents").select("id, school_id, kind, number, data, issued_at").eq("batch_id", /^[0-9a-f-]{36}$/i.test(lot) ? lot : "00000000-0000-0000-0000-000000000000");
  if (n) q = q.eq("number", n);
  const { data } = await q.order("number");
  const school = data?.length ? await pdfSchool(s.supabase, data[0].school_id) : null;
  if (!data?.length || !school) return new Response("Document introuvable.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const list = data as unknown as IssuedDoc[];
  return pdfResponse(await documentsPdf(school, list), `${list[0].kind}-${list.length === 1 ? list[0].number : list[0].data.class}.pdf`);
}
