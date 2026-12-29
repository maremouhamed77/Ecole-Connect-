import { CivilityField } from "@/components/civility-field";
import Link from "next/link";
import { saveParent } from "@/app/admin/actions";
import { Field, Form, Submit } from "@/components/form";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { isKnownRelation } from "@/lib/parente";

export const metadata = { title: "Parents/Tuteurs" };

export default async function Parents({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const sp = await searchParams;
  const { supabase, schoolId } = await requireRole("admin");
  let q = supabase.from("parents").select("*, student_parents(relationship, students(id, first_name, last_name, matricule))").eq("school_id", schoolId);
  if (sp.q) {
    const s = sp.q.replace(/[,()%]/g, " ").trim();
    q = q.or(`first_name.ilike.%${s}%,last_name.ilike.%${s}%,phone.ilike.%${s}%`);
  }
  const { data } = await q.order("last_name").limit(500);
  return (
    <>
      <PageHeader title="Parents/Tuteurs" subtitle="Un parent/tuteur peut être rattaché à plusieurs enfants." />
      <details className="card mb-4">
        <summary className="cursor-pointer font-semibold text-navy">+ Ajouter un parent/tuteur</summary>
        <Form action={saveParent} className="mt-4 grid gap-3 sm:grid-cols-3">
          <CivilityField /><Field name="first_name" label="Prénom" required /><Field name="last_name" label="Nom" required />
          <Field name="phone" label="Téléphone" placeholder="+221 …" /><Field name="email" label="E-mail" type="email" />
          <Field name="profession" label="Profession" />
          <div className="flex items-end"><Submit>Créer</Submit></div>
        </Form>
      </details>
      <form className="card mb-4 flex gap-3" role="search">
        <input name="q" defaultValue={sp.q} placeholder="Nom ou téléphone" className="input max-w-sm" />
        <button className="btn-primary">Rechercher</button>
      </form>
      {!data?.length ? <Empty>Aucun parent/tuteur enregistré.</Empty> : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>Nom</th><th>Téléphone</th><th>Enfants et lien de parenté</th><th>Compte</th></tr></thead>
            <tbody>
              {data.map((p) => {
                const kids = (p.student_parents ?? []).map((x: { relationship: string; students: { id: string; first_name: string; last_name: string; matricule: string } }) => ({ ...x.students, relationship: x.relationship }));
                return (
                  <tr key={p.id}>
                    <td><Link href={`/admin/parents/${p.id}`} className="link">{p.last_name.toUpperCase()} {p.first_name}</Link></td>
                    <td>{p.phone ?? "—"}</td>
                    <td className="text-sm">{kids.map((k: { first_name: string; matricule: string; relationship: string }) => `${k.first_name} (N° ${k.matricule}${isKnownRelation(k.relationship) ? `, ${k.relationship}` : ", lien à préciser"})`).join(", ") || "—"}</td>
                    <td>{p.user_id ? <Badge tone="green">Actif</Badge> : <Badge>Aucun</Badge>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
