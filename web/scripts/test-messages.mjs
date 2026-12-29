// Qui peut écrire à qui, et signalements. Base LOCALE uniquement.
// Usage : cd web && node --env-file=.env.local scripts/test-messages.mjs
import { createClient } from "@supabase/supabase-js";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!/127\.0\.0\.1|localhost/.test(url ?? "")) throw new Error("Base locale uniquement");
const opt = { auth: { persistSession: false } };
const svc = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, opt);
const run = Date.now().toString(36), PWD = "Essai-2026-ok";
let ok = 0, ko = 0; const users = [], schools = [];
const t = (n, c, d = "") => { if (c) { ok++; console.log("  ✓", n); } else { ko++; console.log("  ✗", n, d); } };
const must = ({ data, error }, what) => { if (error) throw new Error(`${what} : ${error.message}`); return data; };
const one = async (table, row) => must(await svc.from(table).insert(row).select().single(), table);

async function school(tag, type) {
  const s = await one("schools", { name: `École ${tag}`, code: `MSG-${tag}-${run}`.toUpperCase().slice(0, 20), school_type: type }); schools.push(s.id);
  const sid = { school_id: s.id };
  const person = async (key, role) => {
    const email = `${key}.${tag}.${run}@messages.example`;
    const { user } = must(await svc.auth.admin.createUser({ email, password: PWD, email_confirm: true, user_metadata: { full_name: key, username: `${key}.${tag}.${run}` } }), key);
    users.push(user.id); must(await svc.from("memberships").insert({ ...sid, user_id: user.id, role }), "accès");
    const c = createClient(url, anon, opt); must(await c.auth.signInWithPassword({ email, password: PWD }), "connexion");
    return { id: user.id, c };
  };
  const [admin, p1, p2, e1, e2, par, off] = await Promise.all([person("dir", "admin"), person("prof1", "teacher"), person("prof2", "teacher"), person("eleve1", "student"), person("eleve2", "student"), person("parent", "parent"), person("prof3", "teacher")]);
  const y = await one("academic_years", { ...sid, label: "2026-2027", starts_on: "2026-10-01", ends_on: "2027-07-31", is_current: true });
  const l = await one("levels", { ...sid, name: "Niveau" }), su = await one("subjects", { ...sid, code: "MATH", name: "Maths" });
  const [c1, c2] = [await one("classes", { ...sid, academic_year_id: y.id, level_id: l.id, name: "C1" }), await one("classes", { ...sid, academic_year_id: y.id, level_id: l.id, name: "C2" })];
  const teacher = (u, n, x = {}) => one("teachers", { ...sid, user_id: u?.id, first_name: "Prof", last_name: n, ...x });
  const T1 = await teacher(p1, "Un"), T2 = await teacher(p2, "Deux"), T3 = await teacher(off, "Trois", { status: "archive" });
  const S1 = await one("students", { ...sid, matricule: "1", first_name: "Awa", last_name: "Test", user_id: e1.id });
  const S2 = await one("students", { ...sid, matricule: "2", first_name: "Modou", last_name: "Autre", user_id: e2.id });
  const P = await one("parents", { ...sid, user_id: par.id, first_name: "Aïda", last_name: "Test", civility: "Mme" });
  must(await svc.from("student_parents").insert({ student_id: S1.id, parent_id: P.id, relationship: "mère" }), "lien");
  must(await svc.from("class_subjects").insert([{ ...sid, class_id: c1.id, subject_id: su.id, teacher_id: T1.id }, { ...sid, class_id: c2.id, subject_id: su.id, teacher_id: T2.id }]), "cours");
  must(await svc.from("enrollments").insert([{ ...sid, student_id: S1.id, class_id: c1.id, academic_year_id: y.id }, { ...sid, student_id: S2.id, class_id: c2.id, academic_year_id: y.id }]), "inscriptions");
  const open = (u, side, to, student = null) => u.c.rpc("open_conversation", { p_school: s.id, p_side: side, p_to: to, p_subject: "Question", p_body: "Bonjour", p_student: student });
  const to = async (u, side, student = null) => must(await u.c.rpc("message_recipients", { p_school: s.id, p_side: side, p_student: student }), "destinataires").map((x) => x.value).sort();
  const list = async (u, side) => must(await u.c.rpc("my_conversations", { p_school: s.id, p_side: side }), "liste");
  const reads = async (u, conv) => must(await u.c.from("messages").select("id").eq("conversation_id", conv), "lecture").length;
  const say = (u, side, conv, body = "Réponse") => u.c.rpc("send_message", { p_conv: conv, p_side: side, p_body: body });
  return { id: s.id, admin, p1, p2, e1, e2, par, T1, T2, T3, S1, S2, P, open, to, list, reads, say };
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify([...b].sort());

try {
  const [A, U] = await Promise.all([school("lyc", "lycee"), school("sup", "superieur")]);
  const E = (x) => `enseignant:${x.id}`, K = (x) => `eleve:${x.id}`, PA = (x) => `parent:${x.id}`;
  let r;
  console.log("Destinataires proposés");
  t("parent : l'administration seule", same(await A.to(A.par, "famille", A.S1.id), ["administration"]));
  t("élève : l'administration et ses enseignants", same(await A.to(A.e1, "eleve"), ["administration", E(A.T1)]), await A.to(A.e1, "eleve"));
  t("enseignant : l'administration et ses collègues actifs", same(await A.to(A.p1, "enseignant"), ["administration", E(A.T2)]));
  t("enseignant, avec un élève : l'élève, jamais ses parents", same(await A.to(A.p1, "enseignant", A.S1.id), [K(A.S1)]));
  t("enseignant : pas l'élève d'une autre classe", same(await A.to(A.p1, "enseignant", A.S2.id), []));
  t("administration : les enseignants", same(await A.to(A.admin, "administration"), [E(A.T1), E(A.T2)]));
  t("administration, avec un élève : l'élève et ses parents", same(await A.to(A.admin, "administration", A.S1.id), [K(A.S1), PA(A.P)]));
  t("un parent ne se fait pas passer pour l'administration, un élève ou un enseignant", (await Promise.all(["administration", "eleve", "enseignant"].map((x) => A.to(A.par, x)))).every((x) => !x.length));

  console.log("Envois refusés");
  for (const [n, u, side, to, st] of [["parent vers l'enseignant de son enfant", A.par, "famille", E(A.T1), A.S1.id], ["parent sous l'habit d'un élève", A.par, "eleve", E(A.T1)], ["enseignant vers un parent", A.p1, "enseignant", PA(A.P), A.S1.id],
    ["élève vers un parent", A.e1, "eleve", PA(A.P)], ["élève vers un enseignant qu'il n'a pas", A.e1, "eleve", E(A.T2)], ["élève vers un autre élève", A.e1, "eleve", K(A.S2)], ["enseignant vers un élève d'une autre classe", A.p1, "enseignant", K(A.S2), A.S2.id], ["enseignant vers lui-même", A.p1, "enseignant", E(A.T1)]]) {
    r = await A.open(u, side, to, st); t(n, /ne pouvez pas écrire/.test(r.error?.message ?? ""), JSON.stringify(r));
  }
  r = await A.par.c.rpc("start_conversation", { p_side: "famille", p_student: A.S1.id, p_subject: "Question", p_body: "Bonjour", p_teacher: A.T1.id }); t("l'ancienne fonction est fermée", !!r.error);
  r = await svc.from("conversations").insert({ school_id: A.id, student_id: A.S1.id, family_user_id: A.par.id, family_name: "X", from_role: "parent", recipient: "enseignant", teacher_id: A.T1.id, subject: "Interdit" }); t("la base elle-même refuse une conversation parent-enseignant", /pas_parent_enseignant/.test(r.error?.message ?? ""), r.error?.message);
  r = await A.p1.c.rpc("student_family_accounts", { p_student: A.S1.id }); t("l'enseignant n'obtient plus les comptes des parents", !r.data?.length);

  console.log("Envois permis, dans les deux sens");
  const conv = {};
  for (const [k, n, u, side, to, st, v, vside] of [
    ["pa", "parent → administration", A.par, "famille", "administration", A.S1.id, A.admin, "administration"], ["ap", "administration → parent", A.admin, "administration", PA(A.P), A.S1.id, A.par, "famille"],
    ["ea", "élève → administration", A.e1, "eleve", "administration", null, A.admin, "administration"], ["ae", "administration → élève", A.admin, "administration", K(A.S1), A.S1.id, A.e1, "eleve"],
    ["ep", "élève → enseignant", A.e1, "eleve", E(A.T1), null, A.p1, "enseignant"], ["pe", "enseignant → élève", A.p1, "enseignant", K(A.S1), A.S1.id, A.e1, "eleve"],
    ["ta", "enseignant → administration", A.p1, "enseignant", "administration", null, A.admin, "administration"], ["at", "administration → enseignant", A.admin, "administration", E(A.T1), null, A.p1, "enseignant"],
    ["tt", "enseignant → collègue", A.p1, "enseignant", E(A.T2), null, A.p2, "enseignant"]]) {
    r = await A.open(u, side, to, st); conv[k] = r.data;
    const got = r.data && (await A.list(v, vside)).find((c) => c.id === r.data);
    const back = r.data && await A.say(v, vside, r.data);
    const seen = r.data && (await A.list(u, side)).find((c) => c.id === r.data);
    t(n, !r.error && Number(got?.unread) === 1 && !back.error && Number(seen?.unread) === 1 && await A.reads(u, r.data) === 2, JSON.stringify([r.error, got, back?.error, seen]));
  }
  t("l'enseignant voit le nom du collègue, le collègue le sien", (await A.list(A.p1, "enseignant")).find((c) => c.id === conv.tt).other_name === "Prof DEUX" && (await A.list(A.p2, "enseignant"))[0].other_name === "Prof UN (enseignant)");
  t("l'administration distingue élève, parent/tuteur (avec son lien) et enseignant", ["(élève)", "(mère)", "(enseignant)"].every(((l) => (x) => l.some((c) => c.other_name.endsWith(x)))(await A.list(A.admin, "administration"))));
  t("le parent ne voit pas les échanges de son enfant", (await A.list(A.par, "famille")).length === 2 && !(await A.reads(A.par, conv.ep)) && !(await A.reads(A.par, conv.ea)));

  console.log("Signalement");
  const reported = async () => must(await A.admin.c.rpc("reported_conversations", { p_school: A.id }), "signalements");
  t("sans signalement, l'administration ne lit pas l'échange enseignant-élève", !(await A.reads(A.admin, conv.ep)) && !(await reported()).length);
  r = await A.admin.c.rpc("in_conversation", { p_conv: conv.ep, p_side: "signalement" }); t("même en se disant prévenue", r.data === false);
  for (const [n, u, side, c] of [["un parent", A.par, "eleve", conv.ep], ["un autre élève", A.e2, "eleve", conv.ep], ["l'administration elle-même", A.admin, "administration", conv.ep], ["une conversation entre collègues", A.p1, "enseignant", conv.tt]]) {
    r = await u.c.rpc("report_conversation", { p_conv: c, p_side: side, p_reason: null }); t(`signalement refusé : ${n}`, !!r.error);
  }
  r = await A.e1.c.rpc("report_conversation", { p_conv: conv.ep, p_side: "eleve", p_reason: "Il me demande de l'argent" }); t("l'élève signale", !r.error, r.error?.message);
  r = await A.e1.c.rpc("report_conversation", { p_conv: conv.ep, p_side: "eleve", p_reason: "encore" }); t("deux clics : un seul signalement", !r.error && (await reported()).length === 1);
  t("l'administration voit le motif et lit tout", (await reported())[0].reason === "Il me demande de l'argent" && await A.reads(A.admin, conv.ep) === 2);
  t("mais pas les autres échanges", !(await A.reads(A.admin, conv.pe)) && !(await A.reads(A.admin, conv.tt)));
  t("ni l'administration d'une autre école", !(await A.reads(U.admin, conv.ep)));
  r = await A.say(A.admin, "signalement", conv.ep); t("elle ne peut pas y écrire", !!r.error);
  t("l'enseignant ne sait pas qu'il est signalé", !must(await A.p1.c.from("conversation_reports").select("id"), "x").length && (await A.p1.c.rpc("conversation_reported", { p_conv: conv.ep })).data === false);
  r = await A.p1.c.rpc("close_conversation_report", { p_conv: conv.ep }); t("et ne peut pas clore un signalement", !!r.error);
  r = await A.admin.c.from("conversation_reports").delete().eq("conversation_id", conv.ep).select(); t("un signalement ne s'efface pas", !r.data?.length);
  r = await A.admin.c.rpc("close_conversation_report", { p_conv: conv.ep }); t("une fois traité, la conversation redevient privée", !r.error && !(await A.reads(A.admin, conv.ep)) && !(await reported()).length);
  r = await A.p1.c.rpc("report_conversation", { p_conv: conv.ep, p_side: "enseignant" }); t("l'enseignant peut signaler aussi", !r.error && (await reported())[0]?.reporter_role === "enseignant");

  console.log("Après le bac");
  t("l'étudiant écrit à l'administration et à ses enseignants", same(await U.to(U.e1, "eleve"), ["administration", E(U.T1)]));
  t("l'administration écrit à l'étudiant, pas à ses parents", same(await U.to(U.admin, "administration", U.S1.id), [K(U.S1)]));
  t("un compte parent n'a personne à qui écrire", same(await U.to(U.par, "famille", U.S1.id), []));
} catch (e) { ko++; console.log("  ✗ ARRÊT :", e.message); } finally {
  for (const s of schools) { const { error } = await svc.from("schools").delete().eq("id", s); if (error) { ko++; console.log("nettoyage :", error.message); } }
  for (const u of users) await svc.auth.admin.deleteUser(u);
}
console.log(`\nRésultat : ${ok} réussis, ${ko} échoués`);
process.exit(ko ? 1 : 0);
