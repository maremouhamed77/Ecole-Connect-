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

  console.log("\nBulletins, frais et messages : entre deux écoles, puis à l'intérieur d'une école");
  must(await svc.from("student_parents").insert([{ student_id: B.student2.id, parent_id: B.parent.id }, { student_id: A.student2.id, parent_id: A.parent.id }]), "student_parents");
  must(await svc.from("enrollments").insert({ ...sid, student_id: A.student.id, class_id: A.cls.id, academic_year_id: A.year.id }), "enrollments A");
  const parentB = await as(B.parentU), parentA = await as(A.parentU), profB = await as(B.teacherU), bAdmin = await as(B.admin);
  for (const X of [A, B]) {
    const ev = await one("evaluations", { school_id: X.id, class_id: X.cls.id, subject_id: X.subject.id, teacher_id: X.teacher.id, title: "Devoir", eval_date: "2026-11-10", period: 1 });
    await one("grades", { evaluation_id: ev.id, school_id: X.id, student_id: X.student2.id, value: 12 });
    if (X === A) await one("grades", { evaluation_id: ev.id, school_id: X.id, student_id: X.student.id, value: 16 });
    await one("fee_items", { school_id: X.id, academic_year_id: X.year.id, label: "Inscription", amount_xof: 50000, due_on: "2026-10-05" });
  }
  const per = (X) => ({ p_class: X.cls.id, p_period: 1 });
  for (const [fn, label] of [["preview_bulletins", "calculer"], ["publish_bulletins", "publier"], ["reopen_bulletins", "rouvrir"]]) {
    r = await a.rpc(fn, per(B)); t(`${label} les bulletins de B est refusé`, !!r.error);
  }
  r = await a.rpc("save_bulletin_council", { ...per(B), p_from: null, p_to: null, p_rows: [] });
  t("écrire l'avis du conseil de B est refusé", !!r.error);
  const note = { class_id: A.cls.id, student_id: A.student2.id, period: 1, subject_id: A.subject.id, school_id: A.id, comment: "Bon travail" };
  r = await profA.from("bulletin_comments").insert(note);
  t("l'enseignant écrit son appréciation dans sa matière", !r.error, r.error?.message);
  r = await profB.from("bulletin_comments").insert({ ...note, student_id: A.student.id });
  t("un enseignant de B n'écrit pas sur un bulletin de A", !!r.error);
  r = await profA.from("bulletin_comments").insert({ ...note, student_id: B.student2.id });
  t("appréciation sur un élève de B refusée", !!r.error);
  r = await parentA.from("bulletin_comments").select("*");
  t("la famille ne voit pas les appréciations avant publication", !r.data?.length);
  r = await parentA.rpc("preview_bulletins", per(A));
  t("la famille ne calcule pas les bulletins de la classe", !!r.error);
  r = await profA.rpc("publish_bulletins", per(A));
  t("un enseignant ne publie pas les bulletins", !!r.error);
  r = await a.rpc("publish_bulletins", per(A));
  t("la direction publie ses bulletins", r.data === 2, r.error?.message);
  r = await parentA.from("bulletins").select("student_id, data");
  t("le parent lit seulement le bulletin de son enfant", r.data?.length === 1 && r.data[0].student_id === A.student2.id);
  t("moyenne et rang exacts", Number(r.data?.[0]?.data.general) === 12 && r.data[0].data.rank === 2 && Number(r.data[0].data.class_avg) === 14, JSON.stringify(r.data?.[0]?.data));
  r = await profA.from("bulletin_comments").update({ comment: "Modifié" }).eq("student_id", A.student2.id).select();
  t("un bulletin publié est figé pour l'enseignant", !r.data?.length);
  r = await a.from("bulletins").update({ mention: "Blâme" }).eq("class_id", A.cls.id).select();
  t("un bulletin ne se modifie pas par l'API", !r.data?.length);
  r = await bAdmin.from("bulletins").select("id").eq("school_id", A.id);
  t("les bulletins de A sont invisibles pour B", !r.error && !r.data.length);
  await a.rpc("reopen_bulletins", per(A));
  r = await parentA.from("bulletins").select("id");
  t("une période rouverte n'est plus visible de la famille", !r.data?.length);

  const pay = (c, student, amount = 20000) => c.rpc("record_fee_payment", { p_student: student, p_amount: amount, p_method: "especes", p_paid_on: "2026-11-02" });
  r = await pay(a, B.student2.id); t("encaisser pour un élève de B est refusé", !!r.error);
  r = await pay(parentA, A.student2.id); t("un parent n'enregistre pas son propre paiement", !!r.error);
  r = await pay(profA, A.student2.id); t("un enseignant n'enregistre pas de paiement", !!r.error);
  r = await pay(a, A.student2.id); t("la direction enregistre un paiement", !r.error, r.error?.message);
  const payId = r.data;
  const many = await Promise.all(Array.from({ length: 8 }, () => pay(a, A.student.id, 1000)));
  const { data: nos } = await a.from("fee_payments").select("receipt_no");
  t("huit encaissements simultanés : aucun numéro de reçu en double", many.every((x) => !x.error) && new Set(nos.map((x) => x.receipt_no)).size === 9);
  r = await a.from("fee_payments").update({ amount_xof: 1 }).eq("id", payId).select(); t("un paiement ne se modifie pas", !r.data?.length);
  r = await a.from("fee_payments").delete().eq("id", payId).select(); t("un paiement ne se supprime pas", !r.data?.length);
  r = await a.from("students").delete().eq("id", A.student2.id).select(); t("un élève avec des paiements ne se supprime pas", !!r.error);
  r = await parentA.from("fee_payments").select("student_id"); t("le parent voit seulement les paiements de son enfant", r.data?.length === 1 && r.data[0].student_id === A.student2.id);
  r = await parentA.rpc("student_balances", { p_school: A.id });
  t("le solde du parent est exact et limité à son enfant", r.data?.length === 1 && Number(r.data[0].due_now) === 50000 && Number(r.data[0].paid) === 20000, JSON.stringify(r.data));
  r = await bAdmin.rpc("student_balances", { p_school: A.id }); t("les soldes de A sont invisibles pour B", !r.data?.length);
  r = await profA.rpc("student_balances", { p_school: A.id }); t("les soldes sont invisibles pour un enseignant", !r.data?.length);
  for (const table of ["fee_items", "fee_payments", "fee_adjustments"]) { r = await profA.from(table).select("id"); t(`${table} invisible pour un enseignant`, !r.data?.length); }
  r = await a.from("fee_items").insert({ ...sid, academic_year_id: A.year.id, class_id: B.cls.id, label: "Pirate", amount_xof: 1, due_on: "2026-11-01" });
  t("un frais sur une classe de B est refusé", !!r.error);
  r = await a.from("fee_adjustments").insert({ ...sid, academic_year_id: A.year.id, student_id: B.student2.id, label: "Pirate", amount_xof: -1 });
  t("une remise pour un élève de B est refusée", !!r.error);
  r = await bAdmin.rpc("cancel_fee_payment", { p_id: payId, p_reason: "pirate" }); t("B n'annule pas un paiement de A", !!r.error);
  r = await a.rpc("cancel_fee_payment", { p_id: payId, p_reason: "Erreur de saisie" }); t("la direction annule avec un motif", !r.error, r.error?.message);
  r = await parentA.rpc("student_balances", { p_school: A.id }); t("un paiement annulé ne compte plus", Number(r.data?.[0]?.paid) === 0);

  const start = (c, side, student, extra = {}) => c.rpc("start_conversation", { p_side: side, p_student: student, p_subject: "Question", p_body: "Bonjour", ...extra });
  r = await start(parentA, "famille", B.student2.id); t("un parent de A n'écrit pas au sujet d'un élève de B", !!r.error);
  r = await start(parentA, "famille", A.student.id); t("un parent n'écrit pas au sujet de l'enfant d'un autre", !!r.error);
  r = await start(parentA, "famille", A.student2.id, { p_teacher: B.teacher.id }); t("un parent de A n'écrit pas à un enseignant de B", !!r.error);
  r = await start(a, "administration", B.student2.id, { p_family: B.parentU.id }); t("la direction de A n'écrit pas aux parents de B", !!r.error);
  r = await start(a, "administration", A.student2.id, { p_family: B.parentU.id }); t("ni en les rattachant à un élève de A", !!r.error);
  r = await a.rpc("student_family_accounts", { p_student: B.student2.id }); t("les contacts des familles de B restent invisibles", !r.data?.length);
  r = await start(parentA, "famille", A.student2.id, { p_teacher: A.teacher.id }); t("un parent écrit à l'enseignant de son enfant", !r.error, r.error?.message);
  const conv = r.data;
  r = await profA.from("messages").select("body").eq("conversation_id", conv); t("l'enseignant lit le message", r.data?.length === 1);
  r = await profA.rpc("my_conversations", { p_school: A.id, p_side: "enseignant" }); t("et il est compté comme non lu", Number(r.data?.[0]?.unread) === 1);
  for (const [who, c] of [["la direction de A", a], ["la direction de B", bAdmin], ["un parent de B", parentB], ["un enseignant de B", profB]]) {
    r = await c.from("messages").select("id").eq("conversation_id", conv); t(`${who} ne lit pas cette conversation privée`, !r.data?.length);
  }
  for (const [side, c] of [["administration", a], ["enseignant", profB], ["famille", parentB]]) {
    r = await c.rpc("send_message", { p_conv: conv, p_side: side, p_body: "intrusion" }); t(`y répondre comme « ${side} » sans en faire partie est refusé`, !!r.error);
  }
  r = await profA.rpc("send_message", { p_conv: conv, p_side: "enseignant", p_body: "Bonjour, avec plaisir." }); t("l'enseignant répond", !r.error, r.error?.message);
  r = await parentA.from("messages").insert({ conversation_id: conv, sender_id: A.teacherU.id, sender_side: "ecole", sender_name: "Prof", body: "faux" }); t("se faire passer pour l'enseignant est refusé", !!r.error);
  r = await parentA.from("messages").delete().eq("conversation_id", conv).select(); t("un message envoyé ne s'efface pas", !r.data?.length);
  r = await client().rpc("my_conversations", { p_school: A.id, p_side: "administration" }); t("un visiteur non connecté n'a accès à rien", !!r.error);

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

  console.log("\nConnexion par numéro d'identifiant");
  // Le même numéro « 2 » existe dans les deux écoles : chacun entre avec son propre mot de passe
  const [elA, elB] = [await user("eleveA2"), await user("eleveB2")];
  must(await svc.auth.admin.updateUserById(elB.id, { password: PWD + "B" }), "mot de passe");
  for (const [X, u] of [[A, elA], [B, elB]]) {
    must(await svc.from("memberships").insert({ school_id: X.id, user_id: u.id, role: "student" }), "accès élève");
    must(await svc.from("students").update({ user_id: u.id, matricule: `num-${run}` }).eq("id", X.student2.id), "compte élève");
  }
  r = await tryLogin(PWD, `NUM-${run}`); t("l'élève de A entre avec son numéro", r.data === elA.email, r.error?.message);
  r = await tryLogin(PWD + "B", `num-${run}`); t("celui de B aussi, avec le même numéro et son mot de passe", r.data === elB.email);
  r = await tryLogin("faux", `num-${run}`); t("un mauvais mot de passe ne révèle rien", r.data === null && !r.error);
  must(await svc.from("students").update({ status: "archive" }).eq("id", A.student2.id), "archivage");
  r = await tryLogin(PWD, `num-${run}`); t("le numéro d'un élève archivé n'ouvre plus rien", !r.data);
  must(await svc.from("students").update({ status: "actif" }).eq("id", A.student2.id), "réactivation");
  await Promise.all(Array.from({ length: 12 }, (_, i) => tryLogin(`faux${i}`, `num-${run}`)));
  r = await tryLogin(PWD, `num-${run}`); t("après 10 échecs, le numéro est bloqué quelques minutes", !r.data);

  console.log("\nIdentifiants : le préfixe ouvre l'espace, le code désigne l'établissement");
  {
    const look = async (login, pass) => { const x = await anon.rpc("login_lookup", { p_login: login, p_password: pass }); if (x.error) throw new Error(x.error.message); return x.data; };
    const info = async (X) => ({ ...(await svc.from("schools").select("enroll_no").eq("id", X.id).single()).data, ...(await svc.from("school_codes").select("code").eq("school_id", X.id).single()).data });
    const [iA, iB] = [await info(A), await info(B)], n = `fam/${run}`, other = `autre-${run}`;
    t("chaque établissement a un code de 4 chiffres et une inscription année-rang", [iA, iB].every((x) => /^\d{4}$/.test(x.code) && /^\d{2}-\d{3,4}$/.test(x.enroll_no)) && iA.code !== iB.code && iA.enroll_no !== iB.enroll_no, JSON.stringify([iA, iB]));
    const [kid, mum, dad] = [await user("enfant"), await user("mere"), await user("pere")];
    for (const [u, p] of [[kid, "Enfant2026!"], [mum, "Mere2026!!"], [dad, "Pere2026!!"]]) must(await svc.auth.admin.updateUserById(u.id, { password: p }), "mot de passe");
    must(await svc.from("memberships").insert([[kid, "student"], [mum, "parent"], [dad, "parent"]].map(([u, role]) => ({ school_id: A.id, user_id: u.id, role }))), "accès");
    must(await svc.from("students").update({ matricule: n, user_id: kid.id }).eq("id", A.student.id), "numéro");
    must(await svc.from("students").update({ matricule: other }).eq("id", A.student2.id), "frère");
    for (const u of [mum, dad]) { const pa = await one("parents", { school_id: A.id, user_id: u.id, first_name: u.username, last_name: "Test" });
      must(await svc.from("student_parents").insert([A.student.id, A.student2.id].map((student_id) => ({ student_id, parent_id: pa.id }))), "lien"); }
    const ELV = `ELV-${iA.code}-${n}`, PAR = `PAR-${iA.code}-${n}`;
    r = await look(ELV, "Enfant2026!"); t("ELV ouvre l'espace élève de son établissement", r?.email === kid.email && r.ctx === `${A.id}:student`, JSON.stringify(r));
    t("minuscules, espaces et tirets oubliés sont acceptés", (await look(` elv ${iA.code}${n.replace("/", " ")} `, "Enfant2026!"))?.email === kid.email);
    t("l'élève n'entre pas avec le préfixe PAR", (await look(PAR, "Enfant2026!")) === null);
    r = await look(PAR, "Mere2026!!"); t("PAR ouvre l'espace parent, chaque parent avec son mot de passe", r?.email === mum.email && r.ctx === `${A.id}:parent` && (await look(PAR, "Pere2026!!"))?.email === dad.email, JSON.stringify(r));
    t("le numéro d'un autre de ses enfants marche aussi", (await look(`PAR-${iA.code}-${other}`, "Mere2026!!"))?.email === mum.email);
    t("un parent n'entre pas avec le préfixe ELV", (await look(ELV, "Mere2026!!")) === null);
    t("le numéro seul ou avec le code d'une autre école n'ouvre rien", (await look(n, "Enfant2026!")) === null && (await look(`ELV-${iB.code}-${n}`, "Enfant2026!")) === null);
    await Promise.all(Array.from({ length: 12 }, (_, i) => look(ELV, `faux${i}`)));
    t("trop d'essais côté élève bloquent l'élève, pas ses parents", (await look(ELV, "Enfant2026!")) === null && (await look(PAR, "Mere2026!!"))?.email === mum.email);
    must(await svc.auth.admin.updateUserById(dad.id, { password: "Mere2026!!" }), "même mot de passe");
    r = await look(PAR, "Mere2026!!"); t("deux parents avec le même mot de passe : personne n'entre à la place de l'autre", r?.ambiguous === true && !r.email, JSON.stringify(r));
    must(await svc.auth.admin.updateUserById(dad.id, { password: "Pere2026!!" }), "retour");

    must(await svc.from("students").update({ matricule: n, user_id: null }).eq("id", B.student.id), "même numéro à B");
    const kidB = await user("enfantb"); must(await svc.from("memberships").insert({ school_id: B.id, user_id: kidB.id, role: "student" }), "accès");
    must(await svc.from("students").update({ user_id: kidB.id }).eq("id", B.student.id), "lien");
    must(await svc.auth.admin.updateUserById(kid.id, { password: PWD }), "même mot de passe"); await svc.from("login_throttle").delete().eq("user_id", kid.id);
    t("même numéro et même mot de passe dans deux écoles : le code les départage", (await look(ELV, PWD))?.email === kid.email && (await look(`ELV-${iB.code}-${n}`, PWD))?.email === kidB.email);

    const no = async (u, X) => (await svc.from("memberships").select("login_no").eq("user_id", u.id).eq("school_id", X.id).single()).data.login_no;
    const [pn, an] = [await no(A.teacherU, A), await no(A.admin, A)];
    t("PROF suit le code, ADM suit le type, l'année et le rang", pn.startsWith(`PROF-${iA.code}-`) && new RegExp(`^ADM-[A-Z]{3}-${iA.enroll_no}$`).test(an), JSON.stringify([pn, an]));
    t("un élève ou un parent n'a pas d'identifiant du personnel", !(await no(kid, A)) && !(await no(mum, A)));
    r = await look(pn.toLowerCase(), PWD); t("PROF ouvre l'espace enseignant", r?.email === A.teacherU.email && r.ctx === `${A.id}:teacher`, JSON.stringify(r));
    t("une adresse e-mail est refusée", (await look(A.teacherU.email, PWD)) === null);
    must(await svc.from("profiles").update({ legacy_login: true }).eq("id", A.admin.id), "ancien compte");
    t("ancien compte : l'e-mail marche en attendant", (await look(A.admin.email, PWD))?.legacy === true && (await look(A.admin.email, PWD))?.legacy === true);
    r = await look(an, PWD); t("ADM ouvre l'administration", r?.email === A.admin.email && r.ctx === `${A.id}:admin`, JSON.stringify(r));
    t("ensuite l'e-mail est refusé", (await look(A.admin.email, PWD)) === null);
    const adm2 = await user("adjoint"); must(await svc.from("memberships").insert({ school_id: A.id, user_id: adm2.id, role: "admin", login_no: "ADM-LYC-99-999" }), "adjoint");
    t("un deuxième administrateur reçoit le suffixe -2, sans pouvoir le choisir", (await no(adm2, A)) === an + "-2", await no(adm2, A));
    const { data: sA } = await svc.from("schools").select("school_type").eq("id", A.id).single();
    must(await svc.from("schools").update({ school_type: "college" }).eq("id", A.id), "type");
    t("l'établissement change de type : ADM suit et l'ancien identifiant marche encore", (await no(A.admin, A)) === `ADM-COL-${iA.enroll_no}` && (await look(an, PWD))?.email === A.admin.email);
    must(await svc.from("schools").update({ school_type: sA.school_type }).eq("id", A.id), "retour du type");
    must(await svc.from("memberships").update({ active: false }).eq("user_id", adm2.id), "retrait");
    t("un accès retiré n'ouvre plus rien", (await look(an + "-2", PWD)) === null);

    const self = await as(A.teacherU), boss = await as(A.admin);
    for (const patch of [{ login_no: "PLT-99999" }, { legacy_login: true }, { username: n }]) t(`on ne modifie pas soi-même ${Object.keys(patch)[0]}`, !!(await self.from("profiles").update(patch).eq("id", A.teacherU.id)).error);
    await boss.from("memberships").update({ login_no: "PROF-0000-1" }).eq("user_id", A.teacherU.id); t("un administrateur ne choisit pas un identifiant", (await no(A.teacherU, A)) === pn);
    await boss.from("schools").update({ enroll_no: "26-000" }).eq("id", A.id); t("ni l'inscription de son établissement", (await info(A)).enroll_no === iA.enroll_no);
    r = await boss.from("school_codes").select("code"); t("il ne lit que le code de son établissement", r.data?.length === 1 && r.data[0].code === iA.code, JSON.stringify(r.data));
    t("et ne peut pas le modifier", !!(await boss.from("school_codes").update({ code: "7777" }).eq("school_id", A.id)).error && !!(await boss.from("school_codes").insert({ code: "7777" })).error);
    t("sans connexion, les codes sont invisibles", !(await anon.from("school_codes").select("code")).data?.length && !(await anon.rpc("my_login_ids")).data?.length);
    r = await self.rpc("my_login_ids"); t("chacun ne voit que ses identifiants", r.data?.length === 1 && r.data[0].login_no === pn, JSON.stringify(r.data));
    must(await svc.from("students").update({ user_id: null, matricule: "1" }).eq("id", B.student.id), "retour");
  }

  console.log("\nPas d'espace parent après le bac");
  r = await parentB.from("students").select("id"); t("au lycée, le parent voit son enfant", r.data?.length === 1);
  for (const type of ["superieur", "formation_pro"]) {
    must(await svc.from("schools").update({ school_type: type }).eq("id", B.id), "type");
    r = await parentB.rpc("my_schools"); t(`${type} : le parent n'a plus d'espace`, r.data?.length === 0, JSON.stringify(r.data));
    const seen = await Promise.all(["students", "enrollments", "bulletins", "fee_payments", "announcements", "conversations"].map((x) => parentB.from(x).select("*").eq("school_id", B.id)));
    t(`${type} : le parent ne lit plus rien par l'API`, seen.every((x) => !x.data?.length));
    r = await (await as(elB, PWD + "B")).from("students").select("id"); t(`${type} : l'étudiant garde son dossier`, r.data?.length === 1);
    const mine = async () => (await (await as(elB, PWD + "B")).rpc("my_login_ids")).data?.[0]?.login_no, code = (await svc.from("school_codes").select("code").eq("school_id", B.id).single()).data.code;
    const lv = (await svc.from("classes").select("level_id").eq("id", B.cls.id).single()).data.level_id, seen2 = [];
    for (const [name, L] of [["Licence 3", "L"], ["Master 1", "M"], ["Doctorat 1", "D"], ["Certificat", "F"]]) {
      must(await svc.from("levels").update({ name }).eq("id", lv), "niveau"); const no = await mine(); seen2.push(no);
      t(`${type} : ${name} donne ETU-${L}`, no === `ETU-${L}-${code}-num-${run}`, no);
    }
    await svc.from("login_throttle").delete().eq("user_id", elB.id); // bloqué par le test des 10 échecs
    const inn = async (l) => (await anon.rpc("login_lookup", { p_login: l, p_password: PWD + "B" })).data?.email === elB.email;
    t(`${type} : l'ancienne lettre, ou aucune, continue d'ouvrir le même compte`, (await inn(seen2[0])) && (await inn(seen2[3])) && (await inn(seen2[0].replace("-L-", "-"))));
  }
} finally {
  if (schoolIds.length) {
    // Les classes référencent niveaux et années sans cascade : on vide dans l'ordre.
    for (const x of ["fee_payments", "class_subjects", "enrollments", "timetable_slots", "evaluations", "classes"]) await svc.from(x).delete().in("school_id", schoolIds);
    const { error } = await svc.from("schools").delete().in("id", schoolIds);
    if (error) console.log("nettoyage :", error.message);
  }
  for (const id of new Set(users.filter(Boolean))) await svc.auth.admin.deleteUser(id);
}
console.log(`\nRésultat : ${ok} attaques refusées ou usages normaux, ${ko} faille(s)`);
process.exit(ko ? 1 : 0);
