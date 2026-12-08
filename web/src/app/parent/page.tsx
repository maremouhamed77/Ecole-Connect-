import { ChildCard } from "@/components/child-card";
import { Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "Mes enfants" };

export default async function ParentHome() {
  const { supabase, schoolId, user, active } = await requireRole("parent");
  const { data: me } = await supabase.from("parents").select("id, first_name").eq("school_id", schoolId).eq("user_id", user.id).maybeSingle();
  // RLS : un parent ne reçoit que ses propres enfants
  const { data: kids } = await supabase.from("students").select("id, first_name, last_name, matricule, birth_date").eq("school_id", schoolId).eq("status", "actif").order("first_name");
  return (
    <>
      <PageHeader title={`Bonjour ${me?.first_name ?? ""}`} subtitle={`Suivi de la scolarité · ${active.school_name}`} />
      {!kids?.length ? <Empty>Aucun enfant n&apos;est rattaché à votre compte. Contactez le secrétariat.</Empty> : (
        <div className="space-y-6">{kids.map((k) => <ChildCard key={k.id} supabase={supabase} student={k} />)}</div>
      )}
    </>
  );
}
