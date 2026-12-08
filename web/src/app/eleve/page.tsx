import { ChildCard } from "@/components/child-card";
import { Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "Mon espace" };

export default async function StudentHome() {
  const { supabase, schoolId, user, active } = await requireRole("student");
  const { data: me } = await supabase.from("students").select("id, first_name, last_name, matricule, birth_date").eq("school_id", schoolId).eq("user_id", user.id).maybeSingle();
  if (!me) return <Empty>Votre dossier n&apos;est pas encore relié à votre compte.</Empty>;
  return (
    <>
      <PageHeader title={`Bonjour ${me.first_name}`} subtitle={active.school_name} />
      <ChildCard supabase={supabase} student={me} />
      <p className="mt-4 text-xs text-slate-400">Ces informations sont en lecture seule. Pour toute correction, adressez-vous au secrétariat.</p>
    </>
  );
}
