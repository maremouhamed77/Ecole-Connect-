import { CivilityField } from "@/components/civility-field";
import Link from "next/link";
import { notFound } from "next/navigation";
import { saveParent } from "@/app/admin/actions";
import { parentLogin } from "@/lib/accounts";
import { AccountBox } from "@/components/account-box";
import { Field, Form, Submit } from "@/components/form";
import { History } from "@/components/history";
import { PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { isKnownRelation } from "@/lib/parente";

export default async function ParentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, schoolId } = await requireRole("admin");
  const { data: p } = await supabase.from("parents").select("*, student_parents(relationship, students(id, first_name, last_name, matricule))")
    .eq("id", id).eq("school_id", schoolId).maybeSingle();
  if (!p) notFound();
  const kids = (p.student_parents ?? []) as { relationship: string; students: { id: string; first_name: string; last_name: string; matricule: string } }[];
  return (
    <>
      <Link href="/admin/parents" className="link text-sm">← Parents/Tuteurs</Link>
      <PageHeader title={`${p.first_name} ${p.last_name.toUpperCase()}`} subtitle="Parent/Tuteur" />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <section className="card">
            <Form action={saveParent} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="id" value={id} />
              <CivilityField defaultValue={p.civility} /><Field name="first_name" label="Prénom" required defaultValue={p.first_name} />
              <Field name="last_name" label="Nom" required defaultValue={p.last_name} />
              <Field name="phone" label="Téléphone" defaultValue={p.phone} /><Field name="email" label="E-mail" type="email" defaultValue={p.email} />
              <Field name="profession" label="Profession" defaultValue={p.profession} />
              <div className="flex items-end"><Submit>Enregistrer</Submit></div>
            </Form>
          </section>
          <section className="card">
            <h2 className="font-semibold text-navy">Enfants rattachés</h2>
            <ul className="mt-2 text-sm">
              {kids.map((k) => (
                <li key={k.students.id} className="py-1">
                  <Link href={`/admin/eleves/${k.students.id}`} className="link">{k.students.first_name} {k.students.last_name.toUpperCase()}</Link>
                  <span className="text-slate-500"> · {k.students.matricule} · {isKnownRelation(k.relationship) ? k.relationship : "lien à préciser sur la fiche de l'élève"}</span>
                </li>
              ))}
              {!kids.length && <li className="text-slate-500">Aucun. Rattachez un enfant depuis la fiche de l&apos;élève.</li>}
            </ul>
          </section>
        </div>
        <div className="space-y-6">
          <AccountBox kind="parent" id={id} userId={p.user_id} login={await parentLogin(supabase, schoolId, id)} />
          <History supabase={supabase} entityId={id} />
        </div>
      </div>
    </>
  );
}
