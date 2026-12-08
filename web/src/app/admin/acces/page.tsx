import { ClassAccounts } from "@/components/class-accounts";
import { PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { classOptions, currentYear } from "@/lib/school";

export const metadata = { title: "Accès élèves et parents" };

export default async function Access() {
  const { supabase, schoolId } = await requireRole("admin");
  const year = await currentYear(supabase, schoolId);
  const classes = await classOptions(supabase, schoolId, year?.id);
  const [{ count: st }, { count: stOk }, { count: pa }, { count: paOk }] = await Promise.all([
    supabase.from("students").select("*", { count: "exact", head: true }).eq("school_id", schoolId).eq("status", "actif"),
    supabase.from("students").select("*", { count: "exact", head: true }).eq("school_id", schoolId).eq("status", "actif").not("user_id", "is", null),
    supabase.from("parents").select("*", { count: "exact", head: true }).eq("school_id", schoolId),
    supabase.from("parents").select("*", { count: "exact", head: true }).eq("school_id", schoolId).not("user_id", "is", null),
  ]);
  return (
    <>
      <PageHeader title="Accès élèves et parents" subtitle={`${stOk ?? 0}/${st ?? 0} élèves et ${paOk ?? 0}/${pa ?? 0} parents ont un accès.`} />
      <section className="card">
        <p className="mb-4 text-sm text-slate-600">
          Créez en une fois les identifiants d&apos;une classe, puis imprimez la fiche à distribuer. L&apos;envoi automatique par SMS sera possible
          une fois un prestataire SMS connecté (non actif pour le moment).
        </p>
        <ClassAccounts classes={classes} />
      </section>
    </>
  );
}
