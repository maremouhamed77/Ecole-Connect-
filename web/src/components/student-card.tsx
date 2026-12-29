import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import { Badge, PageHeader } from "@/components/ui";
import { adapt, isAdultSchool } from "@/lib/terms";
import { isKnownRelation } from "@/lib/parente";
import { fmtDate } from "@/lib/format";
import { ATT_KIND, fmtDay } from "@/lib/scolarite";
import { currentYear } from "@/lib/school";
import { ATTENDANCE_STAFF, FEES_STAFF, type StaffRole } from "@/lib/staff";

type Student = { id: string; first_name: string; last_name: string; matricule: string; status: string; gender: string | null; birth_date: string | null; phone: string | null; address: string | null };
type Parent = { id: string; civility: string | null; first_name: string; last_name: string; phone: string | null; email: string | null };

/** Fiche élève en consultation, pour le surveillant et le comptable. */
export async function StudentCard({ supabase, schoolId, student: s, staff, schoolType }: { supabase: SupabaseClient; schoolId: string; student: Student; staff: StaffRole; schoolType: string | null }) {
  const life = ATTENDANCE_STAFF.includes(staff);
  const year = await currentYear(supabase, schoolId);
  const [{ data: enr }, { data: links }, { data: medical }, { data: att }] = await Promise.all([
    supabase.from("enrollments").select("classes(name)").eq("student_id", s.id).eq("academic_year_id", year?.id ?? "00000000-0000-0000-0000-000000000000").eq("status", "actif").maybeSingle(),
    supabase.from("student_parents").select("relationship, parents(id, civility, first_name, last_name, phone, email)").eq("student_id", s.id),
    life ? supabase.from("student_medical").select("notes").eq("student_id", s.id).maybeSingle() : Promise.resolve({ data: null }),
    life ? supabase.from("attendance").select("id, kind, day, justified").eq("student_id", s.id).order("day", { ascending: false }).limit(10) : Promise.resolve({ data: null }),
  ]);
  const cls = (enr?.classes as unknown as { name: string } | null)?.name ?? "sans classe";
  const info: [string, string | null][] = [
    ["Sexe", s.gender === "F" ? "Féminin" : s.gender === "M" ? "Masculin" : null], ["Date de naissance", s.birth_date ? fmtDate(s.birth_date) : null],
    ["Téléphone", s.phone], ["Adresse", s.address],
  ];
  return (
    <>
      <Link href="/admin/eleves" className="link text-sm">← {adapt("Élèves", schoolType)}</Link>
      <PageHeader title={`${s.first_name} ${s.last_name.toUpperCase()}`} subtitle={`N° d'identifiant ${s.matricule} · ${cls}${year ? ` · ${year.label}` : ""}`}
        actions={<>
          {s.status === "archive" && <Badge tone="red">Archivé</Badge>}
          {FEES_STAFF.includes(staff) && <Link href={`/admin/finances/${s.id}`} className="btn-primary">Frais et paiements</Link>}
        </>} />
      {medical && (
        <section className="mb-6 rounded-2xl bg-amber-50 px-5 py-4 text-sm text-amber-900 ring-1 ring-amber-200">
          <h2 className="font-semibold">Informations médicales (confidentiel)</h2>
          <p className="mt-1 whitespace-pre-line">{medical.notes}</p>
        </section>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        {!isAdultSchool(schoolType) && <section className="card">
          <h2 className="font-semibold text-navy">Parents/Tuteurs</h2>
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {(links ?? []).map((l) => {
              const p = l.parents as unknown as Parent;
              return (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span>{p.civility ? `${p.civility}${p.civility === "M" ? "." : ""} ` : ""}{p.first_name} {p.last_name.toUpperCase()} <span className="text-slate-500">· {isKnownRelation(l.relationship) ? l.relationship : "lien à préciser"}</span></span>
                  {p.phone ? <a href={`tel:${p.phone.replace(/\s/g, "")}`} className="link">{p.phone}</a> : <span className="text-slate-500">pas de téléphone</span>}
                </li>
              );
            })}
            {!links?.length && <li className="py-2 text-slate-500">Aucun parent/tuteur rattaché.</li>}
          </ul>
        </section>}
        <section className="card">
          <h2 className="font-semibold text-navy">Informations personnelles</h2>
          <dl className="mt-3 grid grid-cols-2 gap-4 text-sm">
            {info.map(([k, v]) => <div key={k}><dt className="text-slate-500">{k}</dt><dd className="mt-0.5 font-medium">{v ?? "—"}</dd></div>)}
          </dl>
        </section>
        {life && (
          <section className="card lg:col-span-2">
            <h2 className="font-semibold text-navy">Dernières absences et derniers retards</h2>
            <ul className="mt-3 divide-y divide-slate-100 text-sm">
              {(att ?? []).map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2 py-2.5">
                  <span>{ATT_KIND[a.kind]} · {fmtDay(a.day)}</span>{a.justified ? <Badge tone="green">Justifiée</Badge> : <Badge tone="red">Non justifiée</Badge>}
                </li>
              ))}
              {!att?.length && <li className="py-2 text-slate-500">Aucune absence enregistrée.</li>}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
