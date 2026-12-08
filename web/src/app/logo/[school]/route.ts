import { createClient } from "@/lib/supabase/server";

/** Logo d'un établissement (réservé à ses membres, mis en cache par le navigateur). */
export async function GET(_: Request, { params }: { params: Promise<{ school: string }> }) {
  const { school } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(school)) return new Response("Introuvable", { status: 404 });
  const supabase = await createClient();
  const { data } = await supabase.from("school_logos").select("mime, data").eq("school_id", school).maybeSingle();
  if (!data) return new Response("Introuvable", { status: 404 });
  return new Response(Buffer.from(data.data, "base64"), {
    headers: {
      "Content-Type": data.mime,
      "Cache-Control": "private, max-age=604800, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
