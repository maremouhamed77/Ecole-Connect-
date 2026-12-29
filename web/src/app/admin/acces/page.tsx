import { ClassAccounts } from "@/components/class-accounts";
import { PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { classOptions, currentYear } from "@/lib/school";
import { adapt, isAdultSchool } from "@/lib/terms";

export const metadata = { title: "Accès élèves et parents/tuteurs" };

export default async function Access() {
  const { supabase, schoolId, active } = await requireRole("admin");
  const tr = (x: string) => adapt(x, active.school_type);
  const adult = isAdultSchool(active.school_type);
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
      <PageHeader title={tr("Accès élèves et parents/tuteurs")} subtitle={tr(`${stOk ?? 0}/${st ?? 0} élèves${adult ? "" : ` et ${paOk ?? 0}/${pa ?? 0} parents/tuteurs`} ont un accès.`)} />
      <section className="card">
        <p className="mb-4 text-sm text-slate-600">
          {adult ? "" : "Élèves mineurs : leur identifiant n'est remis qu'à la demande d'un parent/tuteur, enregistrée sur la fiche de l'élève. Seuls ceux dont la demande est enregistrée figurent sur la fiche à imprimer. "}
          Créez en une fois les identifiants d&apos;une classe, puis imprimez la fiche à distribuer. L&apos;envoi automatique par SMS sera possible
          une fois un prestataire SMS connecté (non actif pour le moment).
        </p>
        <ClassAccounts classes={classes} parents={!adult} />
      </section>
    </>
  );
}
