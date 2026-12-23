// =====================================================================
// ÉcoleConnect — Tentatives d'intrusion entre deux établissements
// Chaque test joue le rôle d'un attaquant qui connaît déjà les identifiants internes
// d'une autre école. Un test réussi = l'attaque est refusée PAR LA BASE.
// Crée puis supprime ses propres écoles : base LOCALE uniquement.
// Usage : node --env-file=.env.local scripts/test-isolation.mjs
// =====================================================================
import { createClient } from "@supabase/supabase-js";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!/127\.0\.0\.1|localhost/.test(URL_ ?? "")) { console.error("Refusé : ce script ne s'exécute que sur une base locale."); process.exit(2); }
const client = () => createClient(URL_, ANON, { auth: { persistSession: false } });
const svc = createClient(URL_, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const run = Date.now().toString(36);
const PWD = "Isolation2026!";
let ok = 0, ko = 0;
const t = (name, cond, info = "") => { if (cond) { ok++; console.log("  ✓", name); } else { ko++; console.log("  ✗ FAILLE :", name, info); } };
const must = ({ data, error }, what) => { if (error) throw new Error(`${what} : ${error.message}`); return data; };
const users = [], schoolIds = [];

async function user(name) {
  name = name.toLowerCase();
  const email = `${name}.${run}@isolation.example`;
  const { user } = must(await svc.auth.admin.createUser({ email, password: PWD, email_confirm: true, user_metadata: { full_name: name, username: `${name}.${run}` } }), name);
  users.push(user.id);
  return { id: user.id, email, username: `${name}.${run}` };
}
async function as(u, password = PWD) {
  const c = client();
  const { error } = await c.auth.signInWithPassword({ email: u.email, password });
  return error ? null : c;
}
const one = async (table, row) => must(await svc.from(table).insert(row).select().single(), table);

async function school(tag) {
  const s = await one("schools", { name: `École ${tag}`, code: `ISO-${tag}-${run}`.toUpperCase().slice(0, 20) });
  schoolIds.push(s.id);
  const sid = { school_id: s.id };
  const [admin, teacherU, parentU] = [await user(`dir${tag}`), await user(`prof${tag}`), await user(`parent${tag}`)];
  await svc.from("memberships").insert([
    { ...sid, user_id: admin.id, role: "admin" }, { ...sid, user_id: teacherU.id, role: "teacher" }, { ...sid, user_id: parentU.id, role: "parent" }]);
  const year = await one("academic_years", { ...sid, label: "2026-2027", starts_on: "2026-10-01", ends_on: "2027-07-31", is_current: true });
  const level = await one("levels", { ...sid, name: "Seconde" });
  const subject = await one("subjects", { ...sid, code: "MATH", name: "Maths" });
  const cls = await one("classes", { ...sid, academic_year_id: year.id, level_id: level.id, name: "2nde A" });
  const teacher = await one("teachers", { ...sid, user_id: teacherU.id, first_name: "Prof", last_name: tag });
  const parent = await one("parents", { ...sid, user_id: parentU.id, first_name: "Parent", last_name: tag });
  const student = await one("students", { ...sid, matricule: "1", first_name: "Élève", last_name: tag, medical_notes: "secret médical" });
  const student2 = await one("students", { ...sid, matricule: "2", first_name: "Second", last_name: tag });
  await one("class_subjects", { ...sid, class_id: cls.id, subject_id: subject.id, teacher_id: teacher.id });
  must(await svc.from("enrollments").insert({ ...sid, student_id: student2.id, class_id: cls.id, academic_year_id: year.id }), "enrollments");
  return { id: s.id, admin, teacherU, parentU, year, level, subject, cls, teacher, parent, student, student2 };
}

try {
  const [A, B] = [await school("A"), await school("B")];
  const a = await as(A.admin);
  const sid = { school_id: A.id };
  let r;

  console.log("\nLecture directe : la direction de A vise les données de B");
  for (const table of ["students", "teachers", "parents", "classes", "subjects", "enrollments", "class_subjects", "memberships", "academic_years"]) {
    r = await a.from(table).select("*").eq("school_id", B.id);
    t(`${table} de B invisibles`, !r.error && r.data.length === 0, `${r.data?.length} ligne(s)`);
  }
  r = await a.from("students").update({ first_name: "Piraté" }).eq("id", B.student.id).select();
  t("modifier un élève de B est sans effet", !r.data?.length);
  r = await a.from("students").update({ school_id: B.id }).eq("id", A.student.id).select();
  t("déplacer un élève de A vers B est refusé", !!r.error);

  console.log("\nÉcriture croisée : rattacher une fiche de B à un objet de A");
  r = await a.from("enrollments").insert({ ...sid, student_id: B.student.id, class_id: A.cls.id, academic_year_id: A.year.id });
  t("inscrire un élève de B dans une classe de A est refusé", !!r.error);
  const profA = await as(A.teacherU);
  r = await profA.from("students").select("first_name, medical_notes").eq("id", B.student.id);
  t("un enseignant de A ne lit pas le dossier de cet élève de B", !r.data?.length, JSON.stringify(r.data));
  r = await a.from("student_parents").insert({ student_id: A.student.id, parent_id: B.parent.id });
  t("lier un parent de B à un élève de A est refusé", !!r.error);
  r = await a.from("class_subjects").update({ teacher_id: B.teacher.id }).eq("class_id", A.cls.id).select();
  t("affecter un enseignant de B à une classe de A est refusé", !!r.error);
  const slot = { ...sid, class_id: A.cls.id, weekday: 1, starts: "08:00", ends: "09:00" };
  r = await a.from("timetable_slots").insert({ ...slot, subject_id: B.subject.id });
  t("emploi du temps avec une matière de B refusé", !!r.error);
  r = await a.from("timetable_slots").insert({ ...slot, subject_id: A.subject.id, teacher_id: B.teacher.id });
  t("emploi du temps avec un enseignant de B refusé", !!r.error);
  r = await a.from("evaluations").insert({ ...sid, class_id: A.cls.id, subject_id: A.subject.id, teacher_id: B.teacher.id, title: "Test", eval_date: "2026-12-01" });
  t("évaluation au nom d'un enseignant de B refusée", !!r.error);
  r = await a.from("attendance").insert({ ...sid, student_id: B.student.id, kind: "absence", day: "2026-12-01" });
  t("absence pour un élève de B refusée", !!r.error);
  r = await a.from("announcements").insert({ ...sid, class_id: B.cls.id, title: "Intrusion", body: "x" });
  t("information envoyée à une classe de B refusée", !!r.error);
  r = await a.from("school_events").insert({ ...sid, class_id: B.cls.id, title: "Intrusion", starts_at: "2026-12-01T08:00Z" });
  t("agenda d'une classe de B refusé", !!r.error);
  r = await a.from("assignments").insert({ ...sid, class_id: B.cls.id, kind: "ressource", title: "Intrusion" });
  t("travail publié dans une classe de B refusé", !!r.error);
  r = await a.from("online_sessions").insert({ ...sid, class_id: B.cls.id, title: "Intrusion", starts_at: "2026-12-01T08:00Z", meeting_url: "https://x.example/a" });
  t("cours en ligne dans une classe de B refusé", !!r.error);
  r = await a.from("class_delegates").insert({ ...sid, class_id: A.cls.id, student_id: B.student.id });
  t("délégué de B dans une classe de A refusé", !!r.error);
  r = await a.from("classes").insert({ ...sid, academic_year_id: B.year.id, level_id: B.level.id, name: "Pirate" });
  t("classe de A sur une année de B refusée", !!r.error);

  console.log("\nComptes : une école ne touche pas aux comptes des autres");
  const login = (c, school, email, password = "Pirate2026!", username = null) =>
    c.rpc("school_create_login", { p_school: school, p_email: email, p_password: password, p_full_name: "X", p_username: username, p_civility: null });
  r = await login(a, A.id, B.parentU.email);
  t("l'identifiant interne d'un compte de B n'est pas révélé", !!r.error, JSON.stringify(r.data));
  r = await a.from("memberships").insert({ ...sid, user_id: B.parentU.id, role: "parent" });
  t("rattacher à A un compte de B est refusé", !!r.error);
  r = await a.from("profiles").select("full_name, phone").eq("id", B.parentU.id);
  t("le profil d'un compte de B reste invisible", !r.data?.length, JSON.stringify(r.data));

  const solo = await user("solo");
  await a.from("memberships").insert({ ...sid, user_id: solo.id, role: "parent" });
  await a.rpc("school_reset_password", { p_school: A.id, p_user: solo.id, p_password: "Pirate2026!" });
  t("impossible de s'emparer d'un compte sans école", !(await as(solo, "Pirate2026!")));

  // A crée d'avance le compte d'une future famille de B, puis attend que B le rattache
  const future = { email: `future.${run}@isolation.example` };
  r = await login(a, A.id, future.email);
  const futureId = r.data?.[0]?.user_id;
  if (futureId) users.push(futureId);
  t("une école crée normalement un compte pour elle-même", !!futureId, r.error?.message);
  r = await a.from("memberships").insert({ ...sid, user_id: futureId, role: "parent" });
  t("et le rattache à ses utilisateurs", !r.error, r.error?.message);
  r = await login(a, A.id, future.email);
  t("le même compte peut recevoir un second rôle dans la même école", !r.error && r.data[0].created === false, r.error?.message);
  const b = await as(B.admin);
  r = await login(b, B.id, future.email);
  t("B n'est pas invitée à rattacher un compte dont A connaît le mot de passe", !!r.error, JSON.stringify(r.data));

  console.log("\nDémonstration publique (mot de passe affiché sur le site)");
  const demo = client();
  const d = await demo.auth.signInWithPassword({ email: "proviseur@demo.ecoleconnect.test", password: "Demo2026!" });
  if (d.error) console.log("  – ignoré : données de démonstration absentes");
  else {
    const { data: ds } = await demo.from("schools").select("id").single();
    r = await login(demo, ds.id, `cible.${run}@isolation.example`);
    if (r.data?.[0]) users.push(r.data[0].user_id);
    t("un visiteur de la démo ne crée pas de vrais comptes par l'API", !!r.error, JSON.stringify(r.data));
  }

  console.log("\nDevinette de mot de passe par identifiant");
  const anon = client();
  const tryLogin = (p, n = B.teacherU.username) => anon.rpc("login_email", { p_username: n, p_password: p });
  r = await tryLogin(PWD);
  t("le bon mot de passe fonctionne", r.data === B.teacherU.email, r.error?.message);
  await Promise.all(Array.from({ length: 12 }, (_, i) => tryLogin(`faux${i}`)));
  r = await tryLogin(PWD);
  t("après 10 échecs, l'identifiant est bloqué quelques minutes", !r.data);
  r = await tryLogin(PWD, A.teacherU.username);
  t("les autres comptes ne sont pas gênés", r.data === A.teacherU.email);
} finally {
  if (schoolIds.length) {
    // Les classes référencent niveaux et années sans cascade : on vide dans l'ordre.
    for (const x of ["class_subjects", "enrollments", "timetable_slots", "evaluations", "classes"]) await svc.from(x).delete().in("school_id", schoolIds);
    const { error } = await svc.from("schools").delete().in("id", schoolIds);
    if (error) console.log("nettoyage :", error.message);
  }
  for (const id of new Set(users.filter(Boolean))) await svc.auth.admin.deleteUser(id);
}
console.log(`\nRésultat : ${ok} attaques refusées ou usages normaux, ${ko} faille(s)`);
process.exit(ko ? 1 : 0);
