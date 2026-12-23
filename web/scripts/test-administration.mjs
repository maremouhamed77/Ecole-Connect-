// Élèves à suivre, documents, heures des vacataires : calculs, droits et cloisonnement entre écoles.
// Crée puis supprime ses propres écoles : base LOCALE uniquement.
// Usage : node --env-file=.env.local scripts/test-administration.mjs
import { createClient } from "@supabase/supabase-js";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!/127\.0\.0\.1|localhost/.test(URL_ ?? "")) { console.error("Refusé : ce script ne s'exécute que sur une base locale."); process.exit(2); }
const client = (key = ANON) => createClient(URL_, key, { auth: { persistSession: false } });
const svc = client(process.env.SUPABASE_SERVICE_ROLE_KEY);
const run = Date.now().toString(36), PWD = "Admin2026!", users = [], schools = [];
let ok = 0, ko = 0;
const t = (name, cond, info = "") => { if (cond) { ok++; console.log("  ✓", name); } else { ko++; console.log("  ✗ ÉCHEC :", name, info); } };
const must = ({ data, error }, what) => { if (error) throw new Error(`${what} : ${error.message}`); return data; };
const one = async (table, row) => must(await svc.from(table).insert(row).select().single(), table);
const refused = (name, r, re) => t(name, !!r.error && (!re || re.test(r.error.message)), JSON.stringify(r.error ?? r.data));
const none = (name, r) => t(name, !r.data?.length, JSON.stringify(r.data ?? r.error));

async function account(name, school_id, role) {
  const email = `${name}.${run}@adm.example`.toLowerCase();
  const { user } = must(await svc.auth.admin.createUser({ email, password: PWD, email_confirm: true, user_metadata: { full_name: name } }), name);
  users.push(user.id);
  must(await svc.from("memberships").insert({ school_id, user_id: user.id, role }), "accès");
  const c = client(); must(await c.auth.signInWithPassword({ email, password: PWD }), "connexion");
  return { c, id: user.id };
}
async function school(tag, school_type = "lycee") {
  const s = await one("schools", { name: `École ${tag}`, code: `ADM-${tag}-${run}`.toUpperCase().slice(0, 20), school_type });
  schools.push(s.id);
  const sid = { school_id: s.id };
  const year = await one("academic_years", { ...sid, label: "2026-2027", starts_on: "2026-10-01", ends_on: "2027-07-31", is_current: true });
  const level = await one("levels", { ...sid, name: "Seconde" });
  const [c1, c2] = [await one("classes", { ...sid, academic_year_id: year.id, level_id: level.id, name: "2nde A" }), await one("classes", { ...sid, academic_year_id: year.id, level_id: level.id, name: "2nde B" })];
  const [admin, teacher, parent, e1, e2, e3] = await Promise.all([["dir", "admin"], ["prof", "teacher"], ["par", "parent"], ["e1", "student"], ["e2", "student"], ["e3", "student"]].map(([n, r]) => account(n + tag, s.id, r)));
  const subject = await one("subjects", { ...sid, code: "MATH", name: "Maths" });
  const prof = await one("teachers", { ...sid, user_id: teacher.id, first_name: "Prof", last_name: tag });
  await one("class_subjects", { ...sid, class_id: c1.id, subject_id: subject.id, teacher_id: prof.id });
  const p = await one("parents", { ...sid, user_id: parent.id, first_name: "Parent", last_name: tag });
  const st = [];
  for (const [i, e] of [e1, e2, e3].entries()) {
    const x = await one("students", { ...sid, user_id: e.id, matricule: String(i + 1), first_name: `Élève${i + 1}`, last_name: tag });
    await one("enrollments", { ...sid, student_id: x.id, class_id: i === 2 ? c2.id : c1.id, academic_year_id: year.id });
    st.push(x.id);
  }
  must(await svc.from("student_parents").insert({ student_id: st[0], parent_id: p.id }), "lien parent");
  return { id: s.id, sid, c1, c2, admin: admin.c, teacher: teacher.c, parent: parent.c, e: [e1.c, e2.c, e3.c], eid: [e1.id, e2.id, e3.id], st, subject, prof, year };
}
const DAY = 864e5, today = new Date().toISOString().slice(0, 10), ago = (n) => new Date(Date.parse(today) - n * DAY).toISOString().slice(0, 10);
const wd = new Date(today).getUTCDay();
if (!wd) { console.error("Le dimanche, l'emploi du temps est vide : lancer ce test un autre jour."); process.exit(2); }

try {
  const [A, B] = await Promise.all([school("A"), school("B")]);
  const [s1, s2, s3] = A.st, month = today.slice(0, 7) + "-01";
  // Année large, pour que le test passe toute l'année
  for (const x of [A, B]) must(await svc.from("academic_years").update({ starts_on: ago(200), ends_on: ago(-200) }).eq("id", x.year.id), "année");

  console.log("\nÉlèves à suivre");
  const alerts = async (c = A.admin, p = {}) => must(await c.rpc("student_alerts", { p_school: A.id, ...p }), "alertes");
  t("rien à signaler au départ", !(await alerts()).length);
  const att = (student_id, day, kind = "absence", starts = "08:00") => one("attendance", { ...A.sid, student_id, class_id: A.c1.id, kind, day, starts, justified: false, ...(kind === "retard" ? { minutes: 5 } : { ends: "23:00" }) });
  await att(s1, ago(1)); await att(s1, ago(1), "absence", "10:00"); await att(s1, ago(5)); await att(s1, ago(40));
  t("deux cours manqués le même jour = un seul jour ; 2 jours ne suffisent pas", !(await alerts()).length);
  await att(s1, ago(9));
  let a = (await alerts())[0];
  t("3 jours en 30 jours : signalé, raison et chiffres", a?.student_id === s1 && a.reasons.join() === "absences" && a.absence_days === 3 && a.unjustified_days === 3 && a.absence_days_before === 1, JSON.stringify(a));
  must(await A.admin.from("followup_rules").upsert({ ...A.sid, absence_days: 5, lates: 2, drop_points: 3, low_average: 8 }), "seuils");
  t("l'école relève le seuil : plus de signalement", !(await alerts()).length);
  await att(s2, ago(2), "retard"); await att(s2, ago(3), "retard");
  t("retards", (await alerts())[0]?.reasons.join() === "retards");
  t("fiche d'un élève sans signalement : chiffres rendus, raisons vides", (await alerts(A.admin, { p_student: s1 }))[0]?.reasons.length === 0);

  // Notes : deux matières, avant et après 45 jours. s1 et s2 dans la même classe.
  const fr = await one("subjects", { ...A.sid, code: "FR", name: "Français" });
  await one("class_subjects", { ...A.sid, class_id: A.c1.id, subject_id: fr.id, coefficient: 3 });
  const note = async (subject_id, day, v1, v2) => {
    const ev = await one("evaluations", { ...A.sid, class_id: A.c1.id, subject_id, title: "Devoir", eval_date: day, period: 1 });
    must(await svc.from("grades").insert([[s1, v1], [s2, v2]].map(([student_id, value]) => ({ evaluation_id: ev.id, student_id, ...A.sid, value }))), "notes");
  };
  for (const sub of [A.subject.id, fr.id]) { await note(sub, ago(80), 15, 15); await note(sub, ago(70), 15, 15); await note(sub, ago(20), 9, 9); await note(sub, ago(10), 9, 9); }
  const of = async (id) => (await alerts()).find((x) => x.student_id === id);
  t("toute la classe baisse : personne n'est signalé pour baisse", !(await of(s1)) && !(await of(s2))?.reasons.includes("baisse"));
  must(await svc.from("grades").update({ value: 15 }).eq("student_id", s2).eq("value", 9), "s2 remonte");
  a = await of(s1);
  t("l'élève baisse seul : signalé avec avant / après", a?.reasons.join() === "baisse" && Number(a.previous_avg) === 15 && Number(a.recent_avg) === 9, JSON.stringify(a));
  must(await svc.from("grades").update({ value: 2 }).eq("student_id", s1), "s1");
  a = await of(s1);
  const [bul] = must(await A.admin.rpc("preview_bulletins", { p_class: A.c1.id, p_period: 1 }), "bulletin").filter((x) => x.student_id === s1);
  t("moyenne basse, identique à celle du bulletin", a?.reasons.join() === "moyenne" && Number(a.average) === Number(bul.data.general), JSON.stringify([a, bul.data.general]));
  const subs = must(await A.admin.rpc("student_subjects", { p_school: A.id, p_students: [s1] }), "matières"), math = subs.find((x) => x.subject === "Maths");
  t("notes par matière : élève, classe, avant et après", subs.length === 2 && math.teacher === "Prof A" && [math.average, math.class_average, math.recent_avg, math.previous_avg].map(Number).join() === "2,8.5,2,2", JSON.stringify(subs));
  for (const [n, c] of [["un enseignant", A.teacher], ["un parent", A.parent], ["un élève", A.e[0]], ["l'école B", B.admin], ["un visiteur", client()]]) refused(`${n} n'a pas les notes par matière`, await c.rpc("student_subjects", { p_school: A.id, p_students: [s1] }));
  none("B ne lit pas les notes d'un élève de A sous son propre nom", { data: must(await B.admin.rpc("student_subjects", { p_school: B.id, p_students: [s1] }), "x") });
  const adv = must(await A.admin.from("student_followups").insert({ ...A.sid, student_id: s2, action: "note", advice: "soutien", note: "Soutien" }).select().single(), "conseil");
  t("le conseil suivi est gardé", adv.advice === "soutien");
  refused("un conseil mal formé est refusé", await A.admin.from("student_followups").insert({ ...A.sid, student_id: s2, action: "note", advice: "<b>", note: "x" }));
  for (const [n, c] of [["un enseignant", A.teacher], ["un parent", A.parent], ["un élève", A.e[0]], ["l'école B", B.admin], ["un visiteur", client()]]) refused(`${n} n'a pas les signalements`, await c.rpc("student_alerts", { p_school: A.id }));
  none("B ne lit rien de A en demandant son élève", { data: must(await B.admin.rpc("student_alerts", { p_school: B.id, p_student: s1 }), "x") });

  const fu = must(await A.admin.from("student_followups").insert({ ...A.sid, student_id: s1, action: "appel", note: "Famille jointe", created_name: "Quelqu'un d'autre", created_by: null }).select().single(), "suivi");
  t("l'auteur vient du compte, pas du formulaire", fu.created_name === "dirA" && !!fu.created_by, JSON.stringify(fu));
  refused("un enseignant n'écrit pas de suivi", await A.teacher.from("student_followups").insert({ ...A.sid, student_id: s1, action: "appel" }));
  refused("B n'écrit pas sur un élève de A", await B.admin.from("student_followups").insert({ ...B.sid, student_id: s1, action: "appel" }));
  for (const [n, c] of [["enseignant", A.teacher], ["parent", A.parent], ["élève", A.e[0]], ["école B", B.admin]]) none(`suivi invisible : ${n}`, await c.from("student_followups").select("id"));

  console.log("\nDocuments");
  const issue = (c, kind, students, sch = A.id) => c.rpc("issue_documents", { p_school: sch, p_kind: kind, p_students: students });
  const y = new Date().getUTCFullYear();
  const lot = must(await issue(A.admin, "certificat", [s1, s2]), "certificats");
  const docs = must(await A.admin.from("issued_documents").select("*").eq("batch_id", lot).order("number"), "registre");
  t("numéros à la suite", docs.map((d) => d.number).join() === `CS-${y}-00001,CS-${y}-00002`, docs.map((d) => d.number).join());
  must(await svc.from("students").update({ last_name: "Renommé" }).eq("id", s1), "x");
  t("contenu figé après un changement de nom", must(await A.admin.from("issued_documents").select("data").eq("batch_id", lot).eq("student_id", s1).single(), "x").data.last_name === "A");
  const many = await Promise.all(Array.from({ length: 8 }, () => issue(A.admin, "attestation", [s3])));
  t("8 clics en même temps : 8 numéros différents", many.every((r) => !r.error) && new Set(must(await A.admin.from("issued_documents").select("number").eq("kind", "attestation"), "x").map((d) => d.number)).size === 8);
  t("chaque école a sa numérotation", !!must(await issue(B.admin, "certificat", [B.st[0]], B.id), "x") && must(await B.admin.from("issued_documents").select("number"), "x")[0].number === `CS-${y}-00001`);
  refused("un élève d'une autre école", await issue(A.admin, "certificat", [s1, B.st[0]]), /pas inscrit/);
  refused("B au nom de A", await issue(B.admin, "certificat", [s1]), /non autorisée/);
  refused("un parent", await issue(A.parent, "certificat", [s1]), /non autorisée/);
  refused("un enseignant", await issue(A.teacher, "carte", [s1]), /non autorisée/);
  refused("type inconnu", await issue(A.admin, "diplome", [s1]), /inconnu/);
  refused("écriture directe au registre", await A.admin.from("issued_documents").insert({ ...A.sid, batch_id: lot, student_id: s1, kind: "certificat", number: "CS-9", data: {} }));
  for (const [n, c] of [["parent", A.parent], ["enseignant", A.teacher], ["école B", B.admin]]) none(`registre invisible : ${n}`, await c.from("issued_documents").select("id").eq("batch_id", lot));

  console.log("\nHeures des vacataires");
  const P = A.prof.id;
  must(await A.admin.from("teacher_contracts").insert({ teacher_id: P, ...A.sid, kind: "vacataire", hourly_rate_xof: 5000 }), "contrat");
  for (const [n, c] of [["enseignant", A.teacher], ["parent", A.parent], ["élève", A.e[0]], ["école B", B.admin]]) none(`taux horaire invisible : ${n}`, await c.from("teacher_contracts").select("*").eq("teacher_id", P));
  refused("B ne pose pas de contrat sur un enseignant de A", await B.admin.from("teacher_contracts").upsert({ teacher_id: P, ...B.sid, kind: "vacataire" }));
  const slot = (o) => one("timetable_slots", { ...A.sid, class_id: A.c1.id, subject_id: A.subject.id, teacher_id: P, weekday: wd, ...o });
  await slot({ starts: "00:00", ends: "02:00" });
  await slot({ starts: "23:50", ends: "23:59" });
  const st = async (m = month) => must(await A.admin.rpc("teacher_statement", { p_teacher: P, p_month: m }), "état");
  const line = async (day, starts, m) => (await st(m)).lines.find((l) => l.day === day && l.starts.startsWith(starts));
  const call = (day, starts, ends, c = A.teacher, cls = A.c1.id) => c.rpc("record_roll_call", { p_class: cls, p_day: day, p_starts: starts, p_ends: ends });
  t("sans appel, un cours passé est à vérifier, pas compté", (await line(ago(7), "00:00", ago(7).slice(0, 7) + "-01"))?.status === "a_verifier");
  t("appel du jour : cours fait, aux heures de l'emploi du temps", must(await call(today, "00:00", "05:00"), "appel") === "fait" && (await line(today, "00:00")).ends === "02:00:00" && (await line(today, "00:00")).status === "fait");
  t("appel d'un cours pas commencé : à confirmer", must(await call(today, "23:50", "23:59"), "appel") === "a_confirmer");
  t("appel d'un autre jour : à confirmer", must(await call(ago(7), "00:00", "02:00"), "appel") === "a_confirmer");
  t("hors emploi du temps : à confirmer", must(await call(today, "03:00", "20:00"), "appel") === "a_confirmer" && (await line(today, "03:00")).planned === false);
  t("jour futur : rien", must(await call(ago(-7), "00:00", "02:00"), "appel") === null);
  refused("classe où il n'enseigne pas", await call(today, "00:00", "02:00", A.teacher, A.c2.id));
  refused("un élève ne constate rien", await call(today, "00:00", "02:00", A.e[0]));
  refused("un enseignant de B non plus", await call(today, "00:00", "02:00", B.teacher));
  refused("l'enseignant ne modifie pas ses heures", await A.teacher.rpc("set_teaching_record", { p_teacher: P, p_class: A.c1.id, p_day: today, p_starts: "03:00", p_ends: "20:00", p_status: "fait" }), /non autorisée/);
  refused("ni par écriture directe", await A.teacher.from("teaching_records").insert({ ...A.sid, teacher_id: P, class_id: A.c1.id, day: today, starts: "05:00", ends: "06:00", planned: false, status: "fait", source: "appel" }));
  t("il lit ses propres constats", must(await A.teacher.from("teaching_records").select("id"), "x").length > 0);
  none("B ne les lit pas", await B.admin.from("teaching_records").select("id"));
  for (const c of [A.teacher, B.admin, A.parent]) { refused("vue d'ensemble refusée", await c.rpc("vacataire_hours", { p_school: A.id, p_month: month })); refused("état refusé", await c.rpc("teacher_statement", { p_teacher: P, p_month: month })); }
  refused("fonctions internes fermées", await A.admin.rpc("teacher_lines", { p_teacher: P, p_month: month }));

  const set = (o, c = A.admin) => c.rpc("set_teaching_record", { p_teacher: P, p_class: A.c1.id, p_day: today, p_starts: "03:00", p_ends: "20:00", p_status: "non_fait", ...o });
  must(await set({}), "refus de l'heure");
  t("l'administration écarte l'heure : un nouvel appel ne la remet pas", must(await call(today, "03:00", "20:00"), "x") !== "fait" && (await line(today, "03:00")).status === "non_fait");
  refused("heure ajoutée sans motif", await set({ p_starts: "20:00", p_ends: "21:30", p_status: "fait" }), /motif/);
  refused("cours à venir", await set({ p_day: ago(-1), p_status: "fait", p_note: "x" }), /pas encore/);
  refused("B sur un enseignant de A", await set({}, B.admin), /non autorisée/);
  refused("classe de B", await set({ p_class: B.c1.id, p_note: "x" }), /autre établissement/);

  // Mois entier passé, calcul à la main : le mois d'avant
  const pm = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 2, 1)), prev = pm.toISOString().slice(0, 10);
  const days = []; for (const d = new Date(pm); d.getUTCMonth() === pm.getUTCMonth(); d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() === wd) days.push(d.toISOString().slice(0, 10));
  must(await svc.from("timetable_slots").delete().eq("teacher_id", P).eq("starts", "23:50"), "x");
  let s = await st(prev);
  t(`prévu : ${days.length} semaines x 2 h`, Number(s.totals.planned) === days.length * 2, JSON.stringify(s.totals));
  must(await A.admin.from("school_closures").insert({ ...A.sid, label: "Fête", starts_on: days[0], ends_on: days[0] }), "fermeture");
  s = await st(prev);
  t("un jour sans cours retire 2 h prévues", Number(s.totals.planned) === (days.length - 1) * 2 && s.lines.find((l) => l.day === days[0]).status === "sans_cours");
  refused("valider avec des cours à vérifier", await A.admin.rpc("validate_statement", { p_teacher: P, p_month: prev }), /à vérifier/);
  must(await set({ p_day: days[1], p_starts: "00:00", p_ends: "02:00" }), "non fait");
  must(await A.admin.rpc("confirm_month", { p_teacher: P, p_month: prev }), "confirmer");
  must(await set({ p_day: days[2], p_starts: "20:00", p_ends: "21:30", p_status: "fait", p_note: "Rattrapage" }), "rattrapage");
  // Une 2e classe au même moment : la même heure n'est pas payée deux fois
  must(await set({ p_class: A.c2.id, p_day: days[2], p_starts: "20:30", p_ends: "22:00", p_status: "fait", p_note: "Classes regroupées" }), "regroupées");
  s = await st(prev);
  const expected = (days.length - 2) * 2 + 2;
  t(`fait : ${expected} h, montant ${expected * 5000}`, Number(s.totals.done) === expected && Number(s.totals.amount) === expected * 5000 && Number(s.totals.missed) === 2 && s.totals.overlap, JSON.stringify(s.totals));
  must(await A.admin.rpc("validate_statement", { p_teacher: P, p_month: prev }), "valider");
  must(await A.admin.from("teacher_contracts").update({ hourly_rate_xof: 9000 }).eq("teacher_id", P), "taux");
  s = await st(prev);
  t("état validé : figé malgré le nouveau taux", s.totals.rate === 5000 && !!s.validated_at && s.validated_name === "dirA");
  refused("mois validé : plus de changement", await set({ p_day: days[1], p_starts: "00:00", p_ends: "02:00", p_status: "fait" }), /déjà validé/);
  refused("ni de confirmation en lot", await A.admin.rpc("confirm_month", { p_teacher: P, p_month: prev }), /déjà validé/);
  const over = must(await A.admin.rpc("vacataire_hours", { p_school: A.id, p_month: prev }), "vue");
  t("la vue d'ensemble montre les chiffres figés", over.length === 1 && Number(over[0].totals.amount) === expected * 5000);
  must(await A.admin.rpc("reopen_statement", { p_teacher: P, p_month: prev }), "rouvrir");
  t("rouvert : le nouveau taux s'applique", (await st(prev)).totals.rate === 9000);
  refused("un enseignant ne valide pas", await A.teacher.rpc("validate_statement", { p_teacher: P, p_month: prev }), /non autorisée/);
  must(await svc.from("schools").update({ status: "suspendu" }).eq("id", A.id), "suspendre");
  refused("école suspendue : plus de signalements", await A.admin.rpc("student_alerts", { p_school: A.id }));
} catch (e) { ko++; console.log("  ✗ ARRÊT :", e.message); } finally {
  for (const x of ["evaluations", "timetable_slots", "class_subjects", "enrollments", "classes"]) await svc.from(x).delete().in("school_id", schools);
  const { error } = await svc.from("schools").delete().in("id", schools);
  if (error) { ko++; console.log("nettoyage :", error.message); }
  await Promise.all(users.map((id) => svc.auth.admin.deleteUser(id)));
}
console.log(`\nRésultat : ${ok} réussis, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
