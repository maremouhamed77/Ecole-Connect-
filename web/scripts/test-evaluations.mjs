// Évaluation des professeurs : période, étoiles, justification, anonymat, droits et cloisonnement entre écoles.
// Crée puis supprime ses propres écoles : base LOCALE uniquement.
// Usage : node --env-file=.env.local scripts/test-evaluations.mjs
import { createClient } from "@supabase/supabase-js";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!/127\.0\.0\.1|localhost/.test(URL_ ?? "")) { console.error("Refusé : ce script ne s'exécute que sur une base locale."); process.exit(2); }
const client = (key = ANON) => createClient(URL_, key, { auth: { persistSession: false } });
const svc = client(process.env.SUPABASE_SERVICE_ROLE_KEY);
const run = Date.now().toString(36), PWD = "Evaluer2026!", users = [], schools = [];
let ok = 0, ko = 0;
const t = (name, cond, info = "") => { if (cond) { ok++; console.log("  ✓", name); } else { ko++; console.log("  ✗ ÉCHEC :", name, info); } };
const must = ({ data, error }, what) => { if (error) throw new Error(`${what} : ${error.message}`); return data; };
const one = async (table, row) => must(await svc.from(table).insert(row).select().single(), table);
const refused = (name, r, re) => t(name, !!r.error && (!re || re.test(r.error.message)), JSON.stringify(r.error ?? r.data));
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

async function account(name, school_id, role) {
  const email = `${name}.${run}@eva.example`.toLowerCase();
  const { user } = must(await svc.auth.admin.createUser({ email, password: PWD, email_confirm: true, user_metadata: { full_name: name } }), name);
  users.push(user.id);
  if (role) must(await svc.from("memberships").insert({ school_id, user_id: user.id, role }), "accès");
  const c = client(); must(await c.auth.signInWithPassword({ email, password: PWD }), "connexion");
  return { c, id: user.id };
}
async function school(tag, n) {
  const s = await one("schools", { name: `École ${tag}`, code: `EVA-${tag}-${run}`.toUpperCase().slice(0, 20), school_type: "lycee" });
  schools.push(s.id);
  const sid = { school_id: s.id };
  const year = await one("academic_years", { ...sid, label: "2026-2027", starts_on: "2026-10-01", ends_on: "2027-07-31", is_current: true });
  const level = await one("levels", { ...sid, name: "Seconde", sort_order: 1 });
  const [k1, k2] = [await one("classes", { ...sid, name: "2nde A", level_id: level.id, academic_year_id: year.id }), await one("classes", { ...sid, name: "2nde B", level_id: level.id, academic_year_id: year.id })];
  const [admin, tu] = await Promise.all([account("dir" + tag, s.id, "admin"), account("prof" + tag, s.id, "teacher")]);
  const [m1, m2] = [await one("subjects", { ...sid, code: "MATH", name: "Maths" }), await one("subjects", { ...sid, code: "PC", name: "Physique" })];
  const [p1, p2] = [await one("teachers", { ...sid, user_id: tu.id, first_name: "Un", last_name: tag }), await one("teachers", { ...sid, first_name: "Deux", last_name: tag })];
  // p1 : maths et physique en A ; p2 : maths en B
  must(await svc.from("class_subjects").insert([{ ...sid, class_id: k1.id, subject_id: m1.id, teacher_id: p1.id }, { ...sid, class_id: k1.id, subject_id: m2.id, teacher_id: p1.id }, { ...sid, class_id: k2.id, subject_id: m1.id, teacher_id: p2.id }]), "matières");
  const st = await Promise.all(Array.from({ length: n }, async (_, i) => {
    const a = await account(`el${tag}${i}`, s.id, "student");
    const x = await one("students", { ...sid, user_id: a.id, matricule: String(i + 1), first_name: "Élève" + i, last_name: tag });
    await one("enrollments", { ...sid, student_id: x.id, class_id: i < 6 ? k1.id : k2.id, academic_year_id: year.id });
    return { ...a, sid: x.id };
  }));
  return { id: s.id, admin: admin.c, teacher: tu.c, p1: p1.id, p2: p2.id, st };
}

try {
  const [A, B] = await Promise.all([school("A", 7), school("B", 1)]);
  const boss = await account("super", null, null); must(await svc.from("profiles").update({ is_super_admin: true }).eq("id", boss.id), "super");
  const save = (c, o = {}, id = A.id) => c.rpc("save_teacher_survey", { p_school: id, p_title: "Trimestre 1", p_opens: day(0), p_closes: day(7), ...o });
  const rate = (c, survey, teacher, stars, reason = "Les cours sont bien expliqués.") => c.rpc("answer_teacher_survey", { p_survey: survey, p_teacher: teacher, p_stars: stars, p_reason: reason });
  const mine = async (c) => must(await c.rpc("my_teacher_survey"), "élève");
  const R = "Les cours sont bien expliqués.", [e0, , , , , , e6] = A.st;

  console.log("\nActivation");
  t("avant l'activation, l'élève ne voit rien", !(await mine(e0.c)).length);
  refused("l'élève ne peut pas activer", await save(e0.c), /non autorisée/);
  refused("le professeur ne peut pas activer", await save(A.teacher), /non autorisée/);
  refused("une autre école ne peut pas activer", await save(B.admin), /non autorisée/);
  refused("sans connexion", await save(client()));
  refused("date de fin passée", await save(A.admin, { p_opens: day(-3), p_closes: day(-1) }), /passée/);
  refused("fin avant le début", await save(A.admin, { p_opens: day(5), p_closes: day(3) }), /après le début/);
  const later = must(await save(A.admin, { p_opens: day(20), p_closes: day(25) }), "prévue");
  t("prévue : l'élève ne voit encore rien", !(await mine(e0.c)).length);
  refused("prévue : répondre est refusé", await rate(e0.c, later, A.p1, 4), /pas ouverte/);
  const id = must(await save(A.admin), "ouvrir");
  refused("deux périodes en même temps", await save(A.admin), /déjà prévue/);
  t("le Super Admin active pour une école", !!must(await save(boss.c, {}, B.id), "super"));
  t("une école voit seulement son évaluation", (await mine(B.st[0].c)).length === 1 && (await mine(B.st[0].c))[0].school_id === B.id);

  console.log("\nNotation");
  const list = await mine(e0.c);
  t("un professeur une seule fois, avec ses deux matières", list.length === 1 && list[0].subjects === "Maths, Physique", JSON.stringify(list));
  t("l'élève de l'autre classe voit son professeur", (await mine(e6.c))[0].teacher_id === A.p2);
  for (const n of [0, 6, -1, null]) refused(`note ${n} refusée`, await rate(e0.c, id, A.p1, n), /1 à 5/);
  refused("sans justification", await rate(e0.c, id, A.p1, 1, null), /Justifiez/);
  refused("justification vide", await rate(e0.c, id, A.p1, 1, "              "), /Justifiez/);
  refused("justification trop longue", await rate(e0.c, id, A.p1, 1, "a".repeat(501)), /500/);
  refused("professeur d'une autre classe", await rate(e0.c, id, A.p2, 5), /vos professeurs/);
  refused("élève d'une autre école", await rate(B.st[0].c, id, A.p1, 1), /vos professeurs/);
  refused("un professeur ne répond pas", await rate(A.teacher, id, A.p1, 5), /vos professeurs/);
  must(await rate(e0.c, id, A.p1, 1), "1 sur 5"); t("1 sur 5 est accepté", (await mine(e0.c))[0].done);
  refused("pas deux fois", await rate(e0.c, id, A.p1, 5), /déjà évalué/);
  const twice = await Promise.all([rate(A.st[1].c, id, A.p1, 5), rate(A.st[1].c, id, A.p1, 5)]);
  t("deux clics en même temps : une seule note", twice.filter((r) => !r.error).length === 1);
  for (const [i, n] of [[2, 4], [3, 4], [4, 3]]) must(await rate(A.st[i].c, id, A.p1, n), "note");
  must(await rate(e6.c, id, A.p2, 5), "note p2");

  console.log("\nAnonymat et droits");
  for (const [who, c] of [["direction", A.admin], ["professeur", A.teacher], ["élève", e0.c], ["super admin", boss.c]]) for (const tb of ["teacher_surveys", "teacher_survey_answers", "teacher_survey_votes"]) {
    const r = await c.from(tb).select("*"); t(`${who} : ${tb} illisible`, !r.data?.length, JSON.stringify(r.data));
  }
  refused("écriture directe d'une réponse", await e0.c.from("teacher_survey_answers").insert({ survey_id: id, teacher_id: A.p1, stars: 5, reason: R }));
  for (const f of [["survey_pairs", { p_survey: id }], ["demo_surveys", { p_school: A.id }], ["can_manage_surveys", { p_school: A.id }]]) refused(`fonction interne ${f[0]}`, await A.admin.rpc(...f));
  const row = must(await svc.from("teacher_survey_answers").select("*").eq("survey_id", id).limit(1), "ligne")[0];
  t("une réponse ne porte ni élève, ni classe, ni date", Object.keys(row).sort().join() === "id,reason,stars,survey_id,teacher_id", Object.keys(row).join());
  const logs = must(await svc.from("audit_logs").select("entity, details").eq("school_id", A.id), "journal");
  t("le journal ne dit rien des réponses", !logs.some((l) => /answers|votes/.test(l.entity)) && logs.some((l) => l.entity === "teacher_surveys"));
  const cur = must(await A.admin.rpc("teacher_survey_list", { p_school: A.id }), "liste").find((s) => s.id === id);
  t("participation en nombres", cur.students === 7 && cur.respondents === 6 && cur.answers === 6, JSON.stringify(cur));
  const part = must(await A.admin.rpc("teacher_survey_participation", { p_id: id }), "classes");
  t("participation par classe", part.map((p) => `${p.respondents}/${p.students}`).join() === "5/6,1/1", JSON.stringify(part));
  for (const [who, c] of [["professeur", A.teacher], ["élève", e0.c], ["autre école", B.admin]]) {
    refused(`${who} : liste refusée`, await c.rpc("teacher_survey_list", { p_school: A.id }), /non autorisée/);
    refused(`${who} : participation refusée`, await c.rpc("teacher_survey_participation", { p_id: id }), /non autorisée/);
    refused(`${who} : clôture refusée`, await c.rpc("close_teacher_survey", { p_id: id }), /non autorisée/);
  }
  refused("pas de résultats avant la clôture", await A.admin.rpc("teacher_survey_results", { p_id: id }), /après la clôture/);

  console.log("\nClôture et résultats");
  refused("commencée : le début ne bouge plus", await save(A.admin, { p_id: id, p_opens: day(1) }), /a commencé/);
  must(await save(A.admin, { p_id: id, p_closes: day(9), p_title: "Prolongée" }), "prolonger");
  must(await A.admin.rpc("close_teacher_survey", { p_id: id }), "clôturer");
  refused("après la clôture, plus de réponse", await rate(A.st[5].c, id, A.p1, 5), /pas ouverte/);
  t("après la clôture, l'élève ne voit plus rien", !(await mine(A.st[5].c)).length);
  refused("rouvrir est impossible", await save(A.admin, { p_id: id }), /close/);
  const res = must(await A.admin.rpc("teacher_survey_results", { p_id: id }), "résultats"), r1 = res.find((r) => r.teacher_id === A.p1), r2 = res.find((r) => r.teacher_id === A.p2);
  t("moyenne et répartition", Number(r1.average) === 3.4 && r1.spread.join() === "1,0,1,2,1" && r1.answers === 5 && r1.reasons.length === 5, JSON.stringify(r1));
  t("moins de 5 notes : rien d'affiché", r2.answers === 1 && r2.average === null && r2.spread === null && r2.reasons === null, JSON.stringify(r2));
  for (const [who, c] of [["professeur", A.teacher], ["élève", e0.c], ["autre école", B.admin], ["super admin", boss.c]]) refused(`${who} : résultats refusés`, await c.rpc("teacher_survey_results", { p_id: id }), /non autorisée/);
  must(await A.admin.rpc("close_teacher_survey", { p_id: later }), "annuler");
  t("annulée avant de commencer", must(await A.admin.rpc("teacher_survey_list", { p_school: A.id }), "liste").find((s) => s.id === later).phase === "annulee");
  must(await svc.from("teacher_surveys").update({ opens_on: day(-9), closes_on: day(-1) }).eq("school_id", B.id), "date passée");
  t("la date de fin suffit à fermer", !(await mine(B.st[0].c)).length);
} catch (e) { ko++; console.error("ERREUR", e); } finally {
  for (const s of schools) { const { error } = await svc.from("schools").delete().eq("id", s); if (error) console.error("nettoyage :", error.message); }
  await Promise.all(users.map((u) => svc.auth.admin.deleteUser(u)));
}
console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
