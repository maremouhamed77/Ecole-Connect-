import { CivilityField } from "@/components/civility-field";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteStudent, enrollStudent, linkParent, saveParent, setRelation, setStudentStatus, unlinkParent } from "@/app/admin/actions";
import { familyLogins } from "@/lib/accounts";
import { AccessRequestForm, AccessRequestNote, type AccessRequest } from "@/components/access-request";
import { AccountBox } from "@/components/account-box";
import { RelationField } from "@/components/relation-field";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { History } from "@/components/history";
import { StudentCard } from "@/components/student-card";
import { StudentForm } from "@/components/student-form";
import { Badge, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { ALL_STAFF, OFFICE } from "@/lib/staff";
import { etape } from "@/lib/etapes";
import { fmtDate } from "@/lib/format";
import { isKnownRelation } from "@/lib/parente";
import { classOptions, currentYear } from "@/lib/school";
import { isAdultSchool } from "@/lib/terms";
import { StudentDossier } from "@/components/dossiers";
import { StudentAttendance, StudentGrades } from "@/components/student-results";
import { DocButtons } from "@/components/doc-buttons";
import { AdviceList, FollowupForm, FollowupList, Reasons } from "@/components/followup";
import { advise, type SubjectRow } from "@/lib/conseils";
import { todayDakar } from "@/lib/distance";
import { DEFAULT_RULES, stateOf, type Alert, type Followup, type Rules } from "@/lib/suivi";

export default async function StudentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ cree?: string; periode?: string }> }) {
  const { id } = await params;
  const { cree, periode } = await searchParams;
  const { supabase, schoolId, active, user } = await requireRole("admin", ALL_STAFF);
  const staff = active.staff_role!;
  const { data: s } = await supabase.from("students").select("*").eq("id", id).eq("school_id", schoolId).maybeSingle();
  if (!s) notFound();
  if (!OFFICE.includes(staff)) return <StudentCard supabase={supabase} schoolId={schoolId} student={s} staff={staff} schoolType={active.school_type} />;
  const year = await currentYear(supabase, schoolId);
  const [classes, { data: enr }, { data: links }, { data: allParents }, { data: medical }, { data: al }, { data: fu }, { data: sc }, { data: rulesRow }, { data: subj }, { data: req }] = await Promise.all([
    classOptions(supabase, schoolId, year?.id),
    supabase.from("enrollments").select("*, classes(name), academic_years(label)").eq("student_id", id).order("enrolled_on", { ascending: false }),
    supabase.from("student_parents").select("relationship, parents(*)").eq("student_id", id),
    supabase.from("parents").select("id, first_name, last_name, phone").eq("school_id", schoolId).order("last_name").limit(1000),
    supabase.from("student_medical").select("notes").eq("student_id", id).maybeSingle(),
    supabase.rpc("student_alerts", { p_school: schoolId, p_student: id }),
    supabase.from("student_followups").select("id, student_id, action, note, advice, snooze_until, created_by, created_name, created_at").eq("student_id", id).order("created_at", { ascending: false }),
    supabase.from("schools").select("period_type").eq("id", schoolId).single(),
    supabase.from("followup_rules").select("absence_days, lates, drop_points, low_average").eq("school_id", schoolId).maybeSingle(),
    supabase.rpc("student_subjects", { p_school: schoolId, p_students: [id] }),
    supabase.from("student_access_requests").select("id, requester, channel, requested_on").eq("student_id", id).maybeSingle(),
  ]);
  const alert = ((al ?? []) as Alert[])[0], adult = isAdultSchool(active.school_type), history = (fu ?? []) as Followup[];
  const advice = alert?.reasons.length && stateOf(history[0], todayDakar()) !== "classe"
    ? advise({ alert, subjects: (subj ?? []) as SubjectRow[], history, rules: (rulesRow ?? DEFAULT_RULES) as Rules, today: todayDakar(), adult }) : null;
  const current = enr?.find((e) => e.academic_year_id === year?.id);
  const logins = (await familyLogins(supabase, schoolId, [id])).get(id);
  // Élève mineur sans demande d'un parent/tuteur : la base ne donne pas son identifiant
  const withheld = !!logins && !logins.student, request = req as AccessRequest | null;
  const tutors = (links ?? []).map((l) => { const p = l.parents as unknown as { id: string; first_name: string; last_name: string }; return { id: p.id, name: `${p.first_name} ${p.last_name.toUpperCase()}${isKnownRelation(l.relationship) ? ` (${l.relationship})` : ""}` }; });
  const parentAccounts = (links ?? []).filter((l) => (l.parents as unknown as { user_id: string | null }).user_id).length;
  const linkedIds = new Set((links ?? []).map((l) => (l.parents as unknown as { id: string }).id));
  const otherParents = (allParents ?? []).filter((p) => !linkedIds.has(p.id));

  return (
    <>
      <Link href="/admin/eleves" className="link text-sm">← Élèves</Link>
      <PageHeader title={`${s.first_name} ${s.last_name.toUpperCase()}`}
        subtitle={`N° ${s.matricule} · ${current ? (current.classes as unknown as { name: string }).name : "sans classe"} · ${year?.label ?? ""}`}
        actions={<>
          {s.status === "archive" ? <Badge tone="red">Archivé</Badge> : <Badge tone="green">Actif</Badge>}
        </>} />
      {cree && <p className="mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
        {adult ? "Étudiant" : "Élève"} ajouté, {withheld ? `numéro ${s.matricule}. Élève mineur : son identifiant sera remis à la demande d'un parent/tuteur.` : `identifiant ${logins?.student}.`}{" "}
        <Link href={`/admin/eleves/nouveau${current ? `?classe=${current.class_id}` : ""}`} className="link">{current ? "En ajouter un autre dans la même classe" : "En ajouter un autre"}</Link>
      </p>}

      {logins && (
        <section aria-label="Identifiants de connexion" className="card mb-6 flex flex-wrap gap-x-12 gap-y-4">
          <div>
            <h2 className="text-sm text-slate-500">Identifiant de l&apos;{adult ? "étudiant" : "élève"}</h2>
            <p className={withheld ? "mt-1 font-semibold text-navy" : "mt-1 text-lg font-bold tabular-nums text-navy"}>{logins.student ?? "Remis à la demande d'un parent/tuteur"}</p>
            <p className="mt-1 text-sm">{withheld && !s.user_id ? <Badge tone="amber">Demande à enregistrer</Badge> : s.user_id ? <Badge tone="green">Compte actif</Badge> : <Badge>Compte à créer</Badge>}</p>
          </div>
          {!adult && <div>
            <h2 className="text-sm text-slate-500">Identifiant des parents/tuteurs</h2>
            <p className="mt-1 text-lg font-bold tabular-nums text-navy">{logins.parent}</p>
            <p className="mt-1 text-sm">{!links?.length ? <Badge>Aucun parent/tuteur rattaché</Badge> : parentAccounts === links.length ? <Badge tone="green">{parentAccounts > 1 ? "Comptes actifs" : "Compte actif"}</Badge>
              : <Badge>{parentAccounts ? `${parentAccounts} compte(s) actif(s) sur ${links.length}` : "Compte à créer"}</Badge>}</p>
          </div>}
        </section>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-6 xl:col-span-2">
          <section className="card">
            <h2 className="mb-4 font-semibold text-navy">Informations personnelles</h2>
            <StudentForm student={{ ...s, medical_notes: medical?.notes ?? null }} adult={adult} />
          </section>

          <StudentGrades supabase={supabase} schoolId={schoolId} periodType={sc?.period_type} period={Number(periode)}
            kid={{ id, first_name: s.first_name, last_name: s.last_name, matricule: s.matricule, classId: current?.class_id ?? null, className: null }} />
          <StudentAttendance supabase={supabase} studentId={id} since={year?.starts_on} />

          <section className="card">
            <h2 className="font-semibold text-navy">Scolarité</h2>
            <Form action={enrollStudent} className="mt-3 flex flex-wrap items-end gap-3">
              <input type="hidden" name="student_id" value={id} />
              <Field name="class_id" label={`Classe ${year?.label ?? ""}`.trim()} missing={etape("classes", classes)}>
                <select id="f-class_id" name="class_id" className="input" defaultValue={current?.class_id ?? ""}>
                  <option value="">{classes.length ? "— Choisir —" : "Aucune classe créée"}</option>
                  {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field name="kind" label="Type">
                <select id="f-kind" name="kind" className="input" defaultValue={current?.kind ?? "inscription"}>
                  <option value="inscription">Inscription</option><option value="reinscription">Réinscription</option><option value="transfert">Transfert</option>
                </select>
              </Field>
              <Submit>{current ? "Changer de classe" : "Affecter"}</Submit>
            </Form>
            <h3 className="mt-6 text-sm font-semibold text-slate-700">Historique scolaire</h3>
            <div className="overflow-x-auto"><table className="table mt-2">
              <thead><tr><th>Année</th><th>Classe</th><th>Type</th><th>Date</th><th>Statut</th></tr></thead>
              <tbody>
                {(enr ?? []).map((e) => (
                  <tr key={e.id}>
                    <td>{(e.academic_years as unknown as { label: string }).label}</td>
                    <td>{(e.classes as unknown as { name: string }).name}</td>
                    <td className="capitalize">{e.kind}</td><td>{fmtDate(e.enrolled_on)}</td><td>{e.status}</td>
                  </tr>
                ))}
                {!enr?.length && <tr><td colSpan={5} className="text-slate-500">Aucune inscription.</td></tr>}
              </tbody>
            </table></div>
          </section>

          {!isAdultSchool(active.school_type) && <section id="tuteurs" className="card">
            <h2 className="font-semibold text-navy">Parents/Tuteurs</h2>
            <ul className="mt-3 divide-y divide-slate-100">
              {(links ?? []).map((l) => {
                const p = l.parents as unknown as { id: string; first_name: string; last_name: string; phone: string | null; user_id: string | null };
                return (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span>
                      <Link href={`/admin/parents/${p.id}`} className="link">{p.first_name} {p.last_name.toUpperCase()}</Link>
                      <span className="text-slate-500"> · {isKnownRelation(l.relationship) ? l.relationship : <Badge tone="amber">lien à préciser</Badge>} · {p.phone ?? "pas de téléphone"}</span>{" "}
                      {p.user_id ? <Badge tone="green">compte</Badge> : <Badge>sans compte</Badge>}
                    </span>
                    <ConfirmAction action={unlinkParent} label="Retirer" hidden={{ student_id: id, parent_id: p.id }} />
                    <details className="basis-full">
                      <summary className="link w-fit cursor-pointer text-xs">Modifier le lien de parenté</summary>
                      <Form action={setRelation} className="mt-2 max-w-xs space-y-3">
                        <input type="hidden" name="student_id" value={id} /><input type="hidden" name="parent_id" value={p.id} />
                        <RelationField id={`f-relationship-${p.id}`} value={l.relationship} />
                        <Submit className="btn-secondary btn-sm">Enregistrer le lien</Submit>
                      </Form>
                    </details>
                  </li>
                );
              })}
              {!links?.length && <li className="py-2 text-sm text-slate-500">Aucun parent/tuteur rattaché.</li>}
            </ul>
            <div className="mt-4 grid gap-6 lg:grid-cols-2">
              <Form action={linkParent} className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-700">Rattacher un parent/tuteur existant</h3>
                <input type="hidden" name="student_id" value={id} />
                <Field name="parent_id" label="Parent/Tuteur" missing={etape("parents", otherParents)}>
                  <select id="f-parent_id" name="parent_id" className="input" defaultValue="">
                    <option value="">{otherParents.length ? "— Choisir —" : "Aucun autre parent/tuteur"}</option>
                    {otherParents.map((p) => (
                      <option key={p.id} value={p.id}>{p.last_name.toUpperCase()} {p.first_name} {p.phone ? `(${p.phone})` : ""}</option>
                    ))}
                  </select>
                </Field>
                <RelationField id="f-relationship-existant" />
                <Submit className="btn-secondary">Rattacher</Submit>
              </Form>
              <Form action={saveParent} className="space-y-3" resetOnSuccess>
                <h3 className="text-sm font-semibold text-slate-700">Ajouter un nouveau parent/tuteur</h3>
                <input type="hidden" name="student_id" value={id} />
                <div className="grid grid-cols-2 gap-3">
                  <CivilityField /><Field name="first_name" label="Prénom" required /><Field name="last_name" label="Nom" required defaultValue={s.last_name} />
                  <Field name="phone" label="Téléphone" placeholder="+221 …" /><Field name="email" label="E-mail" type="email" />
                  <RelationField id="f-relationship-nouveau" />
                  <Field name="profession" label="Profession" />
                </div>
                <Submit className="btn-secondary">Ajouter le parent/tuteur</Submit>
              </Form>
            </div>
          </section>}
        </div>

        <div className="min-w-0 space-y-6">
          {withheld ? <AccessRequestForm studentId={id} noBirthDate={!s.birth_date} active={!!s.user_id} tutors={tutors} />
            : <AccountBox kind="student" id={id} userId={s.user_id} login={logins?.student} />}
          {request && <AccessRequestNote request={request} studentId={id} canCancel={!s.user_id} />}
          {current && s.status === "actif" && (
            <section className="card space-y-3">
              <h2 className="font-semibold text-navy">Documents en un clic</h2>
              <DocButtons students={[id]} />
              <p className="text-xs text-slate-500">PDF déjà rempli, numéroté et inscrit au <Link href="/admin/documents#registre" className="link">registre</Link>.</p>
            </section>
          )}
          {current && s.status === "actif" && (
            <StudentDossier supabase={supabase} schoolId={schoolId} studentId={id} adult={isAdultSchool(active.school_type)}
              contacts={isAdultSchool(active.school_type) ? [{ parent_id: null, name: s.first_name, phone: s.phone, relationship: "étudiant", account: !!s.user_id }]
                : (links ?? []).map((l) => { const p = l.parents as unknown as { id: string; first_name: string; last_name: string; phone: string | null; user_id: string | null }; return { parent_id: p.id, name: `${p.first_name} ${p.last_name.toUpperCase()}`, phone: p.phone, relationship: l.relationship, account: !!p.user_id }; })} />
          )}
          <section id="suivi" className="card space-y-3">
            <h2 className="font-semibold text-navy">Suivi</h2>
            {alert?.reasons.length ? <Reasons a={alert} periodType={sc?.period_type} /> : <p className="text-sm text-slate-600">Rien à signaler sur les absences, les retards ou les notes.</p>}
            {advice && <AdviceList studentId={id} advice={advice} adult={adult} />}
            <FollowupList list={history} me={user.id} />
            <details><summary className="btn-secondary btn-sm w-fit">Noter une action</summary><div className="mt-3"><FollowupForm studentId={id} adult={adult} /></div></details>
          </section>
          <section className="card space-y-3">
            <h2 className="font-semibold text-navy">Dossier</h2>
            <p className="text-sm text-slate-600">L&apos;archivage retire l&apos;élève des listes sans effacer son historique.</p>
            {s.status === "actif"
              ? <ConfirmAction action={setStudentStatus} label="Archiver l'élève" confirmLabel="Confirmer l'archivage" hidden={{ id, status: "archive" }} />
              : <ConfirmAction action={setStudentStatus} label="Réactiver" className="btn-secondary btn-sm" hidden={{ id, status: "actif" }} />}
            {staff === "direction" && <div>
              <ConfirmAction action={deleteStudent} label="Supprimer définitivement" confirmLabel="Oui, supprimer le dossier" hidden={{ id }} />
              <p className="mt-1 text-xs text-slate-400">Réservé à la direction.</p>
            </div>}
          </section>
          <History supabase={supabase} entityId={id} />
        </div>
      </div>
    </>
  );
}
