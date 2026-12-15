import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { roomLink, sessionState } from "@/lib/distance";

/** Enregistre la présence de l'élève puis l'envoie dans la salle de visioconférence. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const back = (msg: string) => NextResponse.redirect(new URL(`/eleve/cours-en-ligne?info=${msg}`, req.url));
  if (!/^[0-9a-f-]{36}$/i.test(id)) return back("introuvable");
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.redirect(new URL("/connexion", req.url));
  const { data: s } = await supabase.from("online_sessions").select("id, school_id, starts_at, duration_min, cancelled, meeting_url").eq("id", id).maybeSingle();
  if (!s) return back("introuvable");
  const st = sessionState(s);
  if (st === "annule") return back("annule");
  if (st === "a_venir") return back("pas-encore");
  if (st === "termine") return back("termine");
  const { data: me } = await supabase.from("students").select("id, first_name, last_name").eq("school_id", s.school_id).eq("user_id", auth.user.id).maybeSingle();
  if (me) {
    const { error } = await supabase.from("session_joins").insert({ session_id: s.id, student_id: me.id, school_id: s.school_id });
    if (error && error.code !== "23505") console.error("présence en ligne", error.message);
  }
  return NextResponse.redirect(roomLink(s.meeting_url, me ? `${me.first_name} ${me.last_name}` : null));
}
