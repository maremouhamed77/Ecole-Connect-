// =====================================================================
// ÉcoleConnect — Tests des permissions (RLS) avec les comptes de démo
// Usage : node --env-file=.env.local scripts/test-permissions.mjs
// =====================================================================
import { createClient } from "@supabase/supabase-js";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const svc = createClient(URL_, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const D = "demo.ecoleconnect.test";
let ok = 0, ko = 0;
function t(name, cond, info = "") {
  if (cond) { ok++; console.log("  ✓", name); } else { ko++; console.log("  ✗", name, info); }
}
async function as(email) {
  const c = createClient(URL_, ANON, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email: `${email}@${D}`, password: "Demo2026!" });
  if (error) throw new Error(email + " : " + error.message);
  return c;
}
const count = async (c, table, f = (q) => q) => {
  const { count, error } = await f(c.from(table).select("*", { count: "exact", head: true }));
  if (error) throw new Error(table + " : " + error.message);
  return count;
};

const { data: schools } = await svc.from("schools").select("id, code");
const LYC = schools.find((s) => s.code === "DEMO-LYC").id;
const INST = schools.find((s) => s.code === "DEMO-INST").id;
const totalLyc = await count(svc, "students", (q) => q.eq("school_id", LYC));
const totalInst = await count(svc, "students", (q) => q.eq("school_id", INST));

console.log("\nAnonyme (non connecté)");
const anon = createClient(URL_, ANON, { auth: { persistSession: false } });
t("ne voit aucun élève", (await count(anon, "students")) === 0);
t("ne voit aucun établissement", (await count(anon, "schools")) === 0);

console.log("\nProviseur du Lycée Démo");
const prov = await as("proviseur");
t(`voit les ${totalLyc} élèves de son établissement`, (await count(prov, "students")) === totalLyc);
t("ne voit aucun élève de l'autre établissement", (await count(prov, "students", (q) => q.eq("school_id", INST))) === 0);
t("ne voit qu'un établissement", (await count(prov, "schools")) === 1);
let r = await prov.from("students").insert({ school_id: LYC, matricule: "TEST-1", first_name: "Test", last_name: "Ajout" }).select().single();
t("peut ajouter un élève dans son établissement", !r.error, r.error?.message);
const testId = r.data?.id;
r = await prov.from("students").insert({ school_id: INST, matricule: "TEST-2", first_name: "Intrus", last_name: "X" });
t("ne peut pas ajouter un élève dans un autre établissement", !!r.error);
r = await prov.from("schools").update({ status: "actif" }).eq("id", LYC);
t("ne peut pas modifier le statut/abonnement de son établissement", !!r.error);
r = await prov.from("schools").update({ address: "Adresse modifiée (démo)" }).eq("id", LYC).select();
t("peut modifier l'adresse de son établissement", !r.error && r.data.length === 1, r.error?.message);
const { data: otherTeacher } = await svc.from("teachers").select("id").eq("school_id", INST).limit(1).single();
const { data: lycClass } = await svc.from("classes").select("id").eq("school_id", LYC).limit(1).single();
const { data: lycSubj } = await svc.from("subjects").select("id").eq("school_id", LYC).eq("code", "ESP").single();
r = await prov.from("class_subjects").insert({ school_id: LYC, class_id: lycClass.id, subject_id: lycSubj.id, teacher_id: otherTeacher.id });
t("ne peut pas affecter un enseignant d'un autre établissement", !!r.error);
t("voit le journal d'activité de son établissement", (await count(prov, "audit_logs")) > 0);
r = await prov.from("audit_logs").delete().gt("id", 0).select();
t("ne peut pas effacer le journal d'activité", (r.data ?? []).length === 0);
if (testId) await prov.from("students").delete().eq("id", testId);

console.log("\nAdministrateur de l'Institut Démo");
const adm2 = await as("admin2");
t(`voit uniquement ses ${totalInst} élèves`, (await count(adm2, "students")) === totalInst);
t("ne voit aucun enseignant du Lycée", (await count(adm2, "teachers", (q) => q.eq("school_id", LYC))) === 0);

console.log("\nEnseignant (prof.maths)");
const prof = await as("prof.maths");
const { data: profT } = await svc.from("teachers").select("id, user_id").eq("school_id", LYC).not("user_id", "is", null).single();
const { data: myCs } = await svc.from("class_subjects").select("class_id").eq("teacher_id", profT.id);
const myClassIds = [...new Set(myCs.map((x) => x.class_id))];
const expected = await count(svc, "enrollments", (q) => q.in("class_id", myClassIds));
const seen = await count(prof, "students");
t(`voit seulement les élèves de ses classes (${expected} sur ${totalLyc})`, seen === expected && expected < totalLyc, `vu ${seen}`);
r = await prof.from("students").update({ first_name: "Pirate" }).eq("school_id", LYC).select();
t("ne peut pas modifier une fiche élève", (r.data ?? []).length === 0);
r = await prof.from("class_subjects").update({ coefficient: 20 }).eq("teacher_id", profT.id).select();
t("ne peut pas modifier les coefficients", (r.data ?? []).length === 0);
t("ne voit pas les parents", (await count(prof, "parents")) === 0);

console.log("\nParent (famille Diop, 2 enfants)");
const par = await as("parent.diop");
const kids = (await par.from("students").select("first_name, last_name")).data;
t("voit exactement ses 2 enfants", kids.length === 2 && kids.every((k) => k.last_name === "Diop"), JSON.stringify(kids));
r = await par.from("students").update({ first_name: "X" }).eq("school_id", LYC).select();
t("ne peut rien modifier", (r.data ?? []).length === 0);
t("voit les matières des classes de ses enfants seulement", (await count(par, "class_subjects")) > 0 &&
  (await count(par, "class_subjects")) < (await count(svc, "class_subjects", (q) => q.eq("school_id", LYC))));
t("ne voit pas le journal d'activité", (await count(par, "audit_logs")) === 0);

console.log("\nÉlève (Awa Diop)");
const el = await as("eleve.awa");
const mine = (await el.from("students").select("first_name")).data;
t("ne voit que son propre dossier", mine.length === 1 && mine[0].first_name === "Awa");
r = await el.from("students").update({ first_name: "Modifié" }).select();
t("ne peut pas modifier son dossier", (r.data ?? []).length === 0);
r = await el.from("enrollments").update({ status: "termine" }).select();
t("ne peut pas modifier son inscription", (r.data ?? []).length === 0);
const { data: elUser } = await el.auth.getUser();
r = await el.from("profiles").update({ is_super_admin: true }).eq("id", elUser.user.id);
t("ne peut pas se donner le rôle Super Admin", !!r.error);
r = await el.from("memberships").insert({ school_id: LYC, user_id: elUser.user.id, role: "admin" });
t("ne peut pas se donner le rôle administration", !!r.error);

console.log("\nSuper Administrateur ÉcoleConnect");
const sa = await as("superadmin");
t("voit tous les établissements", (await count(sa, "schools")) >= 2);
t("ne voit AUCUNE donnée élève sans accès justifié", (await count(sa, "students")) === 0);
const stats = (await sa.rpc("platform_school_stats")).data;
t("voit les statistiques agrégées", stats?.length >= 2 && stats.some((s) => s.students > 0));
r = await sa.rpc("open_support_access", { p_school: INST, p_reason: "court" });
t("refuse un accès support sans justification suffisante", !!r.error);
r = await sa.rpc("open_support_access", { p_school: INST, p_reason: "Ticket 42 : problème d'import Excel signalé", p_hours: 1 });
t("ouvre un accès support justifié", !r.error, r.error?.message);
t("voit alors les élèves de cet établissement uniquement", (await count(sa, "students")) === totalInst);
r = await sa.from("students").update({ first_name: "X" }).eq("school_id", INST).select();
t("accès support en lecture seule", (r.data ?? []).length === 0);
const logged = await count(svc, "audit_logs", (q) => q.eq("entity", "support_access_grants").eq("school_id", INST));
t("l'accès support est tracé dans le journal de l'établissement", logged >= 1);
t("l'administration de l'établissement voit l'accès support", (await count(adm2, "support_access_grants")) >= 1);
await svc.from("support_access_grants").delete().eq("school_id", INST);

console.log("\nÉtablissement suspendu");
await svc.from("schools").update({ status: "suspendu" }).eq("id", INST);
t("l'administration d'un établissement suspendu n'accède plus aux données", (await count(adm2, "students")) === 0);
const ms = (await adm2.rpc("my_schools")).data;
t("…mais voit le statut pour afficher un message clair", ms?.[0]?.status === "suspendu");
await svc.from("schools").update({ status: "essai" }).eq("id", INST);

console.log("\nSite commercial, factures et assistance");
r = await anon.rpc("submit_lead", { p_kind: "demo", p_school_name: "Test RLS", p_contact_name: "Visiteur", p_contact_role: null, p_phone: "+221 77 000 00 01",
  p_email: `visiteur.rls@${D}`, p_student_count: 100, p_school_type: "lycee", p_city: "Dakar", p_plan_code: null, p_message: null });
t("un visiteur anonyme peut envoyer une demande", !r.error, r.error?.message);
r = await anon.rpc("submit_lead", { p_kind: "demo", p_school_name: "X", p_contact_name: "Visiteur", p_contact_role: null, p_phone: "abc",
  p_email: "pas-un-email", p_student_count: null, p_school_type: null, p_city: null, p_plan_code: null, p_message: null });
t("…mais les données invalides sont refusées par la base", !!r.error);
t("un visiteur ne peut lire aucune demande", (await count(anon, "leads")) === 0);
r = await anon.from("leads").insert({ kind: "demo", school_name: "Direct", contact_name: "X", phone: "+221770000000", email: "x@y.sn" });
t("…ni insérer directement dans la table", !!r.error);
t("les tarifs actifs sont publics", (await count(anon, "plans")) >= 4);
t("un administrateur d'école ne voit pas les demandes commerciales", (await count(prov, "leads")) === 0);
t("un administrateur voit uniquement ses factures", (await count(prov, "invoices")) === (await count(svc, "invoices", (q) => q.eq("school_id", LYC))) && (await count(adm2, "invoices")) === 0);
r = await prov.from("invoices").update({ status: "payee" }).eq("school_id", LYC).select();
t("un administrateur ne peut pas marquer sa facture payée", (r.data ?? []).length === 0);
const { data: provUser } = await prov.auth.getUser();
r = await prov.from("support_tickets").insert({ school_id: LYC, created_by: provUser.user.id, subject: "Test RLS", message: "Message de test" });
t("un administrateur peut ouvrir un ticket", !r.error, r.error?.message);
t("…invisible pour un autre établissement", (await count(adm2, "support_tickets")) === 0);
t("un parent ne voit ni factures ni tickets", (await count(par, "invoices")) === 0 && (await count(par, "support_tickets")) === 0);
t("le super admin voit les demandes", (await count(sa, "leads")) >= 1);
t("le journal technique du super admin exclut les données élèves", (await count(sa, "audit_logs", (q) => q.eq("entity", "students"))) === 0);
await svc.from("leads").delete().eq("email", `visiteur.rls@${D}`);
await svc.from("support_tickets").delete().eq("subject", "Test RLS");

console.log("\nEnseignement à distance");
{
  const awaC = await as("eleve.awa");
  const nSess = await count(svc, "online_sessions", (q) => q.eq("school_id", LYC));
  t("l'élève voit les cours en ligne de sa classe", (await count(awaC, "online_sessions")) === nSess && nSess > 0);
  t("le parent voit les cours de ses enfants", (await count(par, "online_sessions")) === nSess);
  t("l'enseignant voit ses cours", (await count(prof, "online_sessions")) === nSess);
  t("un autre établissement ne voit aucun cours ni devoir", (await count(adm2, "online_sessions")) === 0 && (await count(adm2, "assignments")) === 0 && (await count(adm2, "submissions")) === 0);
  t("un visiteur anonyme ne voit rien", (await count(anon, "online_sessions")) === 0 && (await count(anon, "assignments")) === 0);
  const { data: live } = await svc.from("online_sessions").select("id, class_id, subject_id").eq("school_id", LYC).ilike("title", "Révisions%").single();
  const { data: awaRow } = await svc.from("students").select("id").eq("email", `eleve.awa@${D}`).single();
  const { data: other } = await svc.from("enrollments").select("student_id").eq("class_id", live.class_id).neq("student_id", awaRow.id).limit(1).single();
  let r2 = await awaC.from("session_joins").insert({ session_id: live.id, student_id: other.student_id, school_id: LYC });
  t("un élève ne peut pas marquer un camarade présent", !!r2.error);
  r2 = await awaC.from("session_joins").insert({ session_id: live.id, student_id: awaRow.id, school_id: LYC });
  t("l'élève enregistre sa propre présence", !r2.error, r2.error?.message);
  await svc.from("session_joins").delete().eq("session_id", live.id).eq("student_id", awaRow.id);
  r2 = await awaC.from("assignments").insert({ school_id: LYC, class_id: live.class_id, kind: "devoir", title: "Faux devoir", body: "x", due_at: new Date().toISOString() });
  t("un élève ne peut pas publier de devoir", !!r2.error);
  const { data: dev } = await svc.from("assignments").select("id").eq("school_id", LYC).ilike("title", "Exercices sur les suites%").single();
  r2 = await par.from("submissions").insert({ assignment_id: dev.id, school_id: LYC, student_id: awaRow.id, body: "fait par le parent" });
  t("un parent ne peut pas rendre le travail à la place de l'élève", !!r2.error);
  r2 = await awaC.from("submissions").insert({ assignment_id: dev.id, school_id: LYC, student_id: awaRow.id, body: "Ma réponse" }).select().single();
  t("l'élève rend son travail", !r2.error, r2.error?.message);
  const subId = r2.data?.id;
  r2 = await awaC.from("submissions").update({ feedback: "Je me donne 20/20" }).eq("id", subId);
  t("l'élève ne peut pas écrire l'appréciation", !!r2.error);
  r2 = await prof.from("submissions").update({ body: "réponse modifiée par le prof" }).eq("id", subId);
  t("l'enseignant ne peut pas modifier le travail de l'élève", !!r2.error);
  r2 = await prof.from("submissions").update({ feedback: "Bien" }).eq("id", subId).select();
  t("l'enseignant donne une appréciation", !r2.error && (r2.data ?? []).length === 1, r2.error?.message);
  r2 = await awaC.from("submissions").update({ body: "trop tard" }).eq("id", subId).select();
  t("un travail corrigé n'est plus modifiable par l'élève", !!r2.error || (r2.data ?? []).length === 0);
  await svc.from("submissions").delete().eq("id", subId);
}

console.log(`\nRésultat : ${ok} réussis, ${ko} échoués`);
process.exit(ko ? 1 : 0);
