import { createClient } from "@/lib/supabase/server";

/** Photo ou document d'une fiche : lien valable 5 minutes, donné seulement à qui a le droit de lire la fiche. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const missing = () => new Response("Introuvable", { status: 404 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return missing();
  const supabase = await createClient();
  const { data } = await supabase.from("life_files").select("path").eq("id", id).maybeSingle();
  if (!data) return missing();
  const { data: link } = await supabase.storage.from("vie-ecole").createSignedUrl(data.path, 300);
  if (!link) return missing();
  return new Response(null, { status: 302, headers: { Location: link.signedUrl, "Cache-Control": "private, max-age=240" } });
}
