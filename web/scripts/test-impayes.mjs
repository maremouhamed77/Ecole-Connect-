// Impayés : montant et détail du retard, relances, droits et cloisonnement entre écoles.
// Crée puis supprime ses propres écoles : base LOCALE uniquement.
// Usage : node --env-file=.env.local scripts/test-impayes.mjs
import { createClient } from "@supabase/supabase-js";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!/127\.0\.0\.1|localhost/.test(URL_ ?? "")) { console.error("Refusé : ce script ne s'exécute que sur une base locale."); process.exit(2); }
const client = (key = ANON) => createClient(URL_, key, { auth: { persistSession: false } });
const svc = client(process.env.SUPABASE_SERVICE_ROLE_KEY);
const run = Date.now().toString(36), PWD = "Impayes2026!", users = [], schools = [];
let ok = 0, ko = 0;
const t = (name, cond, info = "") => { if (cond) { ok++; console.log("  ✓", name); } else { ko++; console.log("  ✗ ÉCHEC :", name, info); } };
const must = ({ data, error }, what) => { if (error) throw new Error(`${what} : ${error.message}`); return data; };
const one = async (table, row) => must(await svc.from(table).insert(row).select().single(), table);
const refused = (name, r, re) => t(name, !!r.error && (!re || re.test(r.error.message)), JSON.stringify(r.error ?? r.data));
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

async function account(name, school_id, role, staff_role) {
  const email = `${name}.${run}@imp.example`.toLowerCase();
  const { user } = must(await svc.auth.admin.createUser({ email, password: PWD, email_confirm: true, user_metadata: { full_name: name } }), name);
  users.push(user.id);
  must(await svc.from("memberships").insert({ school_id, user_id: user.id, role, ...(staff_role ? { staff_role } : {}) }), "accès");
  const c = client(); must(await c.auth.signInWithPassword({ email, password: PWD }), "connexion");
  return { c, id: user.id };
}
async function school(tag, school_type = "lycee") {
  const s = await one("schools", { name: `École ${tag}`, code: `IMP-${tag}-${run}`.toUpperCase().slice(0, 20), school_type });
  schools.push(s.id);
  const sid = { school_id: s.id };
  const year = await one("academic_years", { ...sid, label: "En cours", starts_on: day(-120), ends_on: day(200), is_current: true });
  const [l1, l2] = [await one("levels", { ...sid, name: "Seconde" }), await one("levels", { ...sid, name: "Terminale" })];
  const c1 = await one("classes", { ...sid, academic_year_id: year.id, level_id: l1.id, name: "2nde A" }), c2 = await one("classes", { ...sid, academic_year_id: year.id, level_id: l2.id, name: "Tle A" });
  const [admin, teacher, p1, p2, e1] = await Promise.all([["dir", "admin"], ["prof", "teacher"], ["p1", "parent"], ["p2", "parent"], ["e1", "student"]].map(([n, r]) => account(n + tag, s.id, r)));
  const st = [];
  for (const [i, c] of [[1, c1], [2, c1], [3, c2]]) {
    const x = await one("students", { ...sid, user_id: i === 1 ? e1.id : null, matricule: String(i), first_name: `Élève${i}`, last_name: tag, phone: "77 000 00 01" });
    await one("enrollments", { ...sid, student_id: x.id, class_id: c.id, academic_year_id: year.id }); st.push(x.id);
  }
  const mk = (a, n, phone) => one("parents", { ...sid, user_id: a?.id ?? null, first_name: n, last_name: tag, phone });
  const parents = [await mk(p1, "Un", "77 000 00 02"), await mk(p2, "Deux", null), await mk(null, "Trois", "+221 77 000 00 03")];
  // élève 1 : deux parents avec compte ; élève 2 : un parent sans compte ; élève 3 : aucun parent
  must(await svc.from("student_parents").insert([[0, 0], [0, 1], [1, 2]].map(([i, p]) => ({ student_id: st[i], parent_id: parents[p].id }))), "liens");
  return { id: s.id, sid, year, l2, admin: admin.c, teacher: teacher.c, p1: p1.c, p2: p2.c, e1: e1.c, st, parents };
}

try {
  const [A, B, U] = await Promise.all([school("A"), school("B"), school("U", "superieur")]);
  const [s1, s2, s3] = A.st;
  const rows = async (S = A, o = {}) => must(await S.admin.rpc("late_fee_overview", { p_school: S.id, ...o }), "vue");
  const view = async (S = A) => Object.fromEntries((await rows(S)).map((d) => [d.student_id, d]));
  const fee = async (S, label, amount_xof, due_on, o = {}) => must(await S.admin.from("fee_items").insert({ ...S.sid, academic_year_id: S.year.id, label, amount_xof, due_on, ...o }), "frais");
  const pay = async (s, n, S = A) => must(await S.admin.rpc("record_fee_payment", { p_student: s, p_amount: n, p_method: "especes", p_paid_on: day(0), p_reference: null, p_note: null }), "paiement");
  const remind = (students, o = {}, c = A.admin, id = A.id) => c.rpc("remind_late_fees", { p_school: id, p_students: students, ...o });
  const detail = (d) => d?.lines.map((l) => `${l.label}:${l.left}`).join();
  /** Même total que la page Finances, élève par élève. */
  const same = async (name) => {
    const bal = must(await A.admin.rpc("student_balances", { p_school: A.id }), "soldes"), v = await view();
    t(`${name} : même retard que la page Finances`, bal.every((b) => Math.max(0, b.due_now - b.paid) === Number(v[b.student_id]?.late ?? 0)), JSON.stringify([bal, v]));
  };

  console.log("\nMontant en retard");
  t("aucun frais : personne en retard", !(await rows()).length);
  await fee(A, "Mois 1", 35000, day(-60)); await fee(A, "Mois 2", 35000, day(-30)); await fee(A, "Mois 3", 35000, day(0)); await fee(A, "Mois 4", 35000, day(30));
  await fee(A, "Examen", 10000, day(-10), { level_id: A.l2.id });
  let v = await view();
  t("échéances passées seulement, celle du jour n'est pas en retard", detail(v[s1]) === "Mois 1:35000,Mois 2:35000" && Number(v[s1].late) === 70000, detail(v[s1]));
  t("frais d'un niveau : ses élèves seulement", detail(v[s3]) === "Mois 1:35000,Mois 2:35000,Examen:10000", detail(v[s3]));
  t("du plus gros montant au plus petit", (await rows())[0].student_id === s3); await same("sans paiement");
  await pay(s1, 45000); v = await view();
  t("un paiement couvre d'abord la plus ancienne échéance", detail(v[s1]) === "Mois 2:25000" && v[s1].since === day(-30), detail(v[s1])); await same("paiement partiel");
  const adj = async (s, amount_xof) => must(await A.admin.from("fee_adjustments").insert({ ...A.sid, academic_year_id: A.year.id, student_id: s, label: "Ajustement", amount_xof }), "ajustement");
  await adj(s1, -5000); v = await view(); t("une remise réduit le retard", detail(v[s1]) === "Mois 2:20000", detail(v[s1]));
  await adj(s2, 8000); v = await view(); t("un supplément s'ajoute", Number(v[s2].late) === 78000 && detail(v[s2]).endsWith("Supplément:8000"), detail(v[s2])); await same("remise et supplément");
  await pay(s3, 200000); v = await view(); t("payé d'avance : absent de la liste", !v[s3]); await same("avance");
  t("un seul élève à la demande", (await rows(A, { p_student: s2 })).length === 1);

  console.log("\nRelance");
  let r = must(await remind(A.st, { p_deadline: day(10) }), "relancer");
  t("un relancé, un sans compte, un à jour", r.sent === 1 && r.no_account === 1 && r.up_to_date === 1, JSON.stringify(r));
  const conv = async (c) => must(await c.rpc("my_conversations", { p_school: A.id, p_side: "famille" }), "conv");
  const [c1, c2] = [await conv(A.p1), await conv(A.p2)];
  t("chaque parent a son message, non lu", c1.length === 1 && c2.length === 1 && c1[0].id !== c2[0].id && Number(c1[0].unread) === 1 && c1[0].subject === "Frais de scolarité à régler", JSON.stringify(c1));
  const body = must(await A.p1.from("messages").select("body"), "message")[0].body, fr = (d) => d.split("-").reverse().join("/");
  t("montant, détail, date et délai possible", body.includes("il reste 20 000 FCFA à payer") && body.includes(`- Mois 2, échéance du ${fr(day(-30))} : 20 000 FCFA`) && body.includes("avant le " + fr(day(10))) && /besoin d'un délai/.test(body) && !/Mois 1|Mois 3/.test(body), body);
  t("l'élève de lycée ne reçoit rien", !(await conv(A.e1)).length);
  r = must(await remind([s1]), "encore"); t("pas deux fois le même jour", r.sent === 0 && r.recent === 1);
  const back = async (n) => must(await svc.from("fee_reminders").update({ sent_at: new Date(Date.now() - n * 864e5).toISOString() }).eq("student_id", s1), "recul");
  await back(3); r = must(await remind([s1], { p_min_days: 7 }), "lot"); t("relance groupée : pas avant 7 jours", r.recent === 1);
  const two = await Promise.all([remind([s1]), remind([s1])]);
  t("double clic : un seul envoi", two.reduce((n, x) => n + must(x, "double").sent, 0) === 1);
  t("la relance suit dans la même conversation", (await conv(A.p1)).length === 1 && must(await A.p1.from("messages").select("id"), "x").length === 2);
  must(await A.p1.rpc("send_message", { p_conv: c1[0].id, p_side: "famille", p_body: "Je passe demain." }), "réponse");
  t("le parent répond, l'administration le lit", must(await A.admin.rpc("my_conversations", { p_school: A.id, p_side: "administration" }), "x").some((c) => c.excerpt === "Je passe demain."));
  refused("date passée", await remind([s1], { p_deadline: day(-2) }), /passée/);
  const wa = must(await A.admin.rpc("whatsapp_fee_reminder", { p_student: s2, p_parent: A.parents[2].id }), "whatsapp");
  v = await view();
  t("WhatsApp : numéro et message prêts, relance notée avec le montant", wa.phone === "+221 77 000 00 03" && /78 000 FCFA/.test(wa.text) && v[s2].last_channel === "whatsapp" && v[s2].reminders === 1);
  t("historique : montant de chaque relance", must(await A.admin.from("fee_reminders").select("amount_xof").eq("student_id", s2), "x")[0].amount_xof === 78000);
  refused("WhatsApp : parent d'un autre élève", await A.admin.rpc("whatsapp_fee_reminder", { p_student: s2, p_parent: A.parents[0].id }), /téléphone/);
  refused("WhatsApp : élève à jour", await A.admin.rpc("whatsapp_fee_reminder", { p_student: s3, p_parent: null }));
  await pay(s1, 20000); r = must(await remind([s1]), "payé"); t("payé : plus de relance", r.up_to_date === 1 && r.sent === 0 && !(await view())[s1]);
  const [last] = must(await A.admin.from("fee_payments").select("id").eq("student_id", s1).order("receipt_no", { ascending: false }).limit(1), "x");
  must(await A.admin.rpc("cancel_fee_payment", { p_id: last.id, p_reason: "Chèque refusé" }), "annuler"); t("paiement annulé : de nouveau en retard", Number((await view())[s1]?.late) === 20000);

  console.log("\nAprès le bac");
  await fee(U, "Semestre 1", 150000, day(-5));
  r = must(await remind(U.st, {}, U.admin, U.id), "relance");
  t("l'étudiant est relancé, pas ses parents", r.sent === 1 && /votre scolarité/.test(must(await U.e1.from("messages").select("body"), "x")[0].body) && !must(await U.p1.from("messages").select("id"), "x").length);
  t("WhatsApp à l'étudiant", must(await U.admin.rpc("whatsapp_fee_reminder", { p_student: U.st[1] }), "x").phone === "77 000 00 01");

  console.log("\nDroits");
  for (const [n, c] of [["enseignant", A.teacher], ["parent", A.p1], ["élève", A.e1], ["école B", B.admin], ["visiteur", client()]]) {
    refused(`${n} : liste`, await c.rpc("late_fee_overview", { p_school: A.id }));
    refused(`${n} : relance`, await remind([s1], {}, c));
    refused(`${n} : WhatsApp`, await c.rpc("whatsapp_fee_reminder", { p_student: s2, p_parent: A.parents[2].id }));
    const x = await c.from("fee_reminders").select("*").eq("school_id", A.id); t(`${n} : historique`, !x.data?.length, JSON.stringify(x.data));
  }
  const compta = await account("compta", A.id, "admin", "comptable"), surv = await account("surv", A.id, "admin", "surveillant");
  t("comptable : voit la liste", must(await compta.c.rpc("late_fee_overview", { p_school: A.id }), "x").some((d) => d.student_id === s1));
  must(await svc.from("fee_reminders").delete().eq("student_id", s1), "x");
  r = must(await remind([s1], {}, compta.c), "comptable"); t("comptable : relance envoyée aux deux parents, notée à son nom", r.sent === 1 && must(await compta.c.from("fee_reminders").select("sent_name").eq("student_id", s1), "x")[0].sent_name.startsWith("compta"), JSON.stringify(r));
  t("comptable : WhatsApp prêt", !!must(await compta.c.rpc("whatsapp_fee_reminder", { p_student: s2, p_parent: A.parents[2].id }), "x").text);
  refused("surveillant : liste", await surv.c.rpc("late_fee_overview", { p_school: A.id })); refused("surveillant : relance", await remind([s1], {}, surv.c));
  refused("surveillant : WhatsApp", await surv.c.rpc("whatsapp_fee_reminder", { p_student: s2, p_parent: A.parents[2].id })); t("surveillant : historique", !must(await surv.c.from("fee_reminders").select("id"), "x").length);
  refused("B relance un élève de A depuis son école", await remind([s1], {}, B.admin, B.id), /autre établissement/);
  refused("écriture directe d'une relance", await A.admin.from("fee_reminders").insert({ ...A.sid, student_id: s1, channel: "message", amount_xof: 1 }));
  for (const [f, p] of [["fee_late_lines", { p_school: B.id }], ["fee_message", { p_student: s1, p_deadline: null }], ["fee_family_accounts", { p_student: s1 }], ["demo_fee_reminders", { p_school: A.id }]])
    refused(`fonction interne fermée : ${f}`, await A.admin.rpc(f, p));
  must(await svc.from("schools").update({ status: "suspendu" }).eq("id", A.id), "suspendre");
  refused("école suspendue", await A.admin.rpc("late_fee_overview", { p_school: A.id }));
} catch (e) { ko++; console.log("  ✗ ARRÊT :", e.message); } finally {
  for (const x of ["class_subjects", "enrollments", "classes"]) await svc.from(x).delete().in("school_id", schools);
  const { error } = await svc.from("schools").delete().in("id", schools);
  if (error) { ko++; console.log("nettoyage :", error.message); }
  await Promise.all(users.map((id) => svc.auth.admin.deleteUser(id)));
}
console.log(`\nRésultat : ${ok} réussis, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
