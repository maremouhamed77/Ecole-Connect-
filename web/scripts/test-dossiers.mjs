// Pièces du dossier : ce qui manque, pointage, relances, droits et cloisonnement entre écoles.
// Crée puis supprime ses propres écoles : base LOCALE uniquement.
// Usage : node --env-file=.env.local scripts/test-dossiers.mjs
import { createClient } from "@supabase/supabase-js";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!/127\.0\.0\.1|localhost/.test(URL_ ?? "")) { console.error("Refusé : ce script ne s'exécute que sur une base locale."); process.exit(2); }
const client = (key = ANON) => createClient(URL_, key, { auth: { persistSession: false } });
const svc = client(process.env.SUPABASE_SERVICE_ROLE_KEY);
const run = Date.now().toString(36), PWD = "Dossier2026!", users = [], schools = [];
let ok = 0, ko = 0;
const t = (name, cond, info = "") => { if (cond) { ok++; console.log("  ✓", name); } else { ko++; console.log("  ✗ ÉCHEC :", name, info); } };
const must = ({ data, error }, what) => { if (error) throw new Error(`${what} : ${error.message}`); return data; };
const one = async (table, row) => must(await svc.from(table).insert(row).select().single(), table);
const refused = (name, r, re) => t(name, !!r.error && (!re || re.test(r.error.message)), JSON.stringify(r.error ?? r.data));
const none = (name, r) => t(name, !r.data?.length, JSON.stringify(r.data ?? r.error));

async function account(name, school_id, role) {
  const email = `${name}.${run}@dos.example`.toLowerCase();
  const { user } = must(await svc.auth.admin.createUser({ email, password: PWD, email_confirm: true, user_metadata: { full_name: name } }), name);
  users.push(user.id);
  must(await svc.from("memberships").insert({ school_id, user_id: user.id, role }), "accès");
  const c = client(); must(await c.auth.signInWithPassword({ email, password: PWD }), "connexion");
  return { c, id: user.id };
}
async function school(tag, school_type = "lycee") {
  const s = await one("schools", { name: `École ${tag}`, code: `DOS-${tag}-${run}`.toUpperCase().slice(0, 20), school_type });
  schools.push(s.id);
  const sid = { school_id: s.id };
  const old = await one("academic_years", { ...sid, label: "2025-2026", starts_on: "2025-10-01", ends_on: "2026-07-31", is_current: false });
  const year = await one("academic_years", { ...sid, label: "2026-2027", starts_on: "2026-10-01", ends_on: "2027-07-31", is_current: true });
  const [l1, l2] = [await one("levels", { ...sid, name: "Seconde" }), await one("levels", { ...sid, name: "Terminale" })];
  const c1 = await one("classes", { ...sid, academic_year_id: year.id, level_id: l1.id, name: "2nde A" }), c2 = await one("classes", { ...sid, academic_year_id: year.id, level_id: l2.id, name: "Tle A" });
  const [admin, teacher, p1, p2, e1] = await Promise.all([["dir", "admin"], ["prof", "teacher"], ["p1", "parent"], ["p2", "parent"], ["e1", "student"]].map(([n, r]) => account(n + tag, s.id, r)));
  const subject = await one("subjects", { ...sid, code: "MATH", name: "Maths" });
  const prof = await one("teachers", { ...sid, user_id: teacher.id, first_name: "Prof", last_name: tag });
  await one("class_subjects", { ...sid, class_id: c1.id, subject_id: subject.id, teacher_id: prof.id });
  const st = [];
  for (const [i, c, kind] of [[1, c1, "inscription"], [2, c1, "reinscription"], [3, c2, "inscription"]]) {
    const x = await one("students", { ...sid, user_id: i === 1 ? e1.id : null, matricule: String(i), first_name: `Élève${i}`, last_name: tag, phone: "77 000 00 01" });
    await one("enrollments", { ...sid, student_id: x.id, class_id: c.id, academic_year_id: year.id, kind }); st.push(x.id);
  }
  const mk = (a, n, phone) => one("parents", { ...sid, user_id: a?.id ?? null, first_name: n, last_name: tag, phone });
  const [a, b, c] = [await mk(p1, "Un", "77 000 00 02"), await mk(p2, "Deux", null), await mk(null, "Trois", "+221 77 000 00 03")];
  // élève 1 : deux parents avec compte ; élève 2 : un parent sans compte ; élève 3 : aucun parent
  must(await svc.from("student_parents").insert([[0, a], [0, b], [1, c]].map(([i, p]) => ({ student_id: st[i], parent_id: p.id }))), "liens");
  return { id: s.id, sid, old, year, l1, l2, c1, admin: admin.c, teacher: teacher.c, p1: p1.c, p2: p2.c, e1: e1.c, st, parents: [a, b, c] };
}
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

try {
  const [A, B, U] = await Promise.all([school("A"), school("B"), school("U", "superieur")]);
  const [s1, s2, s3] = A.st;
  const view = async (S = A) => Object.fromEntries(must(await S.admin.rpc("document_overview", { p_school: S.id }), "vue").map((d) => [d.student_id, d]));
  const doc = async (S, o) => must(await S.admin.from("required_documents").insert({ ...S.sid, ...o }).select().single(), "pièce");
  const mark = (rows, c = A.admin, id = A.id) => c.rpc("mark_documents", { p_school: id, p_rows: rows.map(([s, d, v]) => ({ s, d, v })) });
  const remind = (students, o = {}, c = A.admin, id = A.id) => c.rpc("remind_documents", { p_school: id, p_students: students, ...o });

  console.log("\nCe qui manque");
  t("aucune pièce demandée : personne n'est incomplet", !Object.keys(await view()).length);
  const birth = await doc(A, { label: "Extrait de naissance", detail: "Original", position: 1 });
  const photo = await doc(A, { label: "Photos", yearly: true, position: 2 });
  const exeat = await doc(A, { label: "Exeat", new_only: true, position: 3 });
  const bfem = await doc(A, { label: "Diplôme", level_id: A.l2.id, position: 4 });
  let v = await view();
  const labels = (s) => v[s].missing.map((m) => m.label).join();
  t("nouvel élève de Seconde", labels(s1) === "Extrait de naissance,Photos,Exeat", labels(s1));
  t("réinscrit : la pièce des nouveaux n'est pas demandée", labels(s2) === "Extrait de naissance,Photos", labels(s2));
  t("Terminale : la pièce de son niveau en plus", labels(s3) === "Extrait de naissance,Photos,Exeat,Diplôme", labels(s3));
  t("contacts : deux comptes, un téléphone", v[s1].contacts.length === 2 && v[s1].contacts.every((c) => c.account) && !v[s2].contacts[0].account && !v[s3].contacts.length, JSON.stringify(v[s1].contacts));
  refused("même pièce deux fois", await A.admin.from("required_documents").insert({ ...A.sid, label: "photos" }), /duplicate/);

  console.log("\nPointage");
  must(await mark([[s1, birth.id, "recu"], [s1, exeat.id, "dispense"]]), "pointer");
  v = await view(); t("reçu et dispensé ne manquent plus", labels(s1) === "Photos" && v[s1].required === 3, labels(s1));
  const [line] = must(await A.admin.rpc("document_status", { p_school: A.id, p_student: s1 }), "statut");
  t("qui et quand", line.recorded_name === "dirA" && !!line.recorded_at);
  must(await mark([[s1, birth.id, "manquant"]]), "annuler"); v = await view(); t("annuler un pointage", v[s1].missing_count === 2);
  must(await mark([[s1, birth.id, "recu"], [s1, photo.id, "recu"]]), "pointer");
  must(await svc.from("student_documents").update({ academic_year_id: A.old.id }).eq("student_id", s1), "an dernier");
  v = await view(); t("l'an dernier : l'extrait reste valable, les photos sont à redonner", labels(s1) === "Photos", labels(s1));
  must(await mark([[s1, photo.id, "recu"]]), "photos"); v = await view(); t("photos redonnées : dossier complet", v[s1].missing_count === 0);
  refused("statut inconnu", await mark([[s1, birth.id, "peut-être"]]));
  refused("pièce de B sur un élève de A", await mark([[s1, (await doc(B, { label: "Pièce B" })).id, "recu"]]), /autre établissement/);
  refused("élève de B", await mark([[B.st[0], birth.id, "recu"]]), /autre établissement/);
  must(await A.admin.from("required_documents").update({ active: false }).eq("id", bfem.id), "retirer");
  v = await view(); t("pièce plus demandée : disparaît", !labels(s3).includes("Diplôme"));

  console.log("\nRelance");
  must(await mark([[s1, birth.id, "manquant"]]), "annuler");
  let r = must(await remind(A.st, { p_deadline: day(10) }), "relancer");
  t("un dossier relancé, deux sans compte", r.sent === 1 && r.no_account === 2 && r.recent === 0, JSON.stringify(r));
  const conv = async (c) => must(await c.rpc("my_conversations", { p_school: A.id, p_side: "famille" }), "conv");
  const [c1, c2] = [await conv(A.p1), await conv(A.p2)];
  t("chaque parent a son message, non lu", c1.length === 1 && c2.length === 1 && c1[0].id !== c2[0].id && Number(c1[0].unread) === 1 && c1[0].subject === "Documents à fournir");
  const text = must(await A.p1.from("messages").select("body, sender_name"), "message")[0];
  t("le message donne la liste exacte, la précision et la date", /Élève1 A \(2nde A\)/.test(text.body) && /- Extrait de naissance : Original/.test(text.body) && !/Photos|Exeat/.test(text.body) && text.body.includes(day(10).split("-").reverse().join("/")), text.body);
  r = must(await remind([s1]), "encore"); t("pas deux fois le même jour", r.sent === 0 && r.recent === 1);
  must(await svc.from("document_reminders").update({ sent_at: new Date(Date.now() - 3 * 864e5).toISOString() }).eq("student_id", s1), "il y a 3 jours");
  r = must(await remind([s1], { p_min_days: 7 }), "lot"); t("relance groupée : pas avant 7 jours", r.recent === 1);
  const two = await Promise.all([remind([s1]), remind([s1])]);
  t("double clic : un seul envoi", two.reduce((n, x) => n + must(x, "double").sent, 0) === 1);
  t("la relance suit dans la même conversation", (await conv(A.p1)).length === 1 && must(await A.p1.from("messages").select("id"), "x").length === 2);
  must(await A.p1.rpc("send_message", { p_conv: c1[0].id, p_side: "famille", p_body: "Je l'apporte demain." }), "réponse");
  t("le parent peut répondre, l'administration le lit", must(await A.admin.rpc("my_conversations", { p_school: A.id, p_side: "administration" }), "x").some((c) => c.excerpt === "Je l'apporte demain."));
  must(await mark([[s1, birth.id, "recu"]]), "reçu");
  r = must(await remind([s1]), "complet"); t("dossier complet : aucune relance", r.complete === 1 && r.sent === 0);
  refused("date passée", await remind([s2], { p_deadline: day(-2) }), /passée/);
  const wa = must(await A.admin.rpc("whatsapp_reminder", { p_student: s2, p_parent: A.parents[2].id }), "whatsapp");
  t("WhatsApp : numéro et message prêts, relance notée", wa.phone === "+221 77 000 00 03" && /Photos/.test(wa.text) && (await view())[s2].last_channel === "whatsapp");
  refused("WhatsApp : parent d'un autre élève", await A.admin.rpc("whatsapp_reminder", { p_student: s2, p_parent: A.parents[0].id }), /téléphone/);

  console.log("\nCe que voit la famille");
  const mine = async (c) => must(await c.rpc("my_documents"), "famille");
  must(await mark([[s1, birth.id, "manquant"]]), "annuler");
  const m = await mine(A.p1);
  t("le parent voit son enfant seulement, sans la pièce dispensée", m.length === 2 && m.every((d) => d.student_id === s1) && !m.some((d) => d.label === "Exeat"), JSON.stringify(m));
  none("l'élève de lycée ne voit rien", { data: await mine(A.e1) }); none("l'enseignant non plus", { data: await mine(A.teacher) });

  console.log("\nAprès le bac");
  await doc(U, { label: "Bac" });
  r = must(await remind(U.st, {}, U.admin, U.id), "relance");
  t("l'étudiant est relancé, pas ses parents", r.sent === 1 && must(await U.e1.from("messages").select("body"), "x")[0].body.includes("votre dossier") && !must(await U.p1.from("messages").select("id"), "x").length);
  t("il voit sa liste, le parent rien", (await mine(U.e1)).length === 1 && !(await mine(U.p1)).length);
  t("WhatsApp à l'étudiant", must(await U.admin.rpc("whatsapp_reminder", { p_student: U.st[1] }), "x").phone === "77 000 00 01");

  console.log("\nDroits");
  for (const [n, c] of [["enseignant", A.teacher], ["parent", A.p1], ["élève", A.e1], ["école B", B.admin], ["visiteur", client()]]) {
    refused(`${n} : vue d'ensemble`, await c.rpc("document_overview", { p_school: A.id })); refused(`${n} : pointage`, await mark([[s1, birth.id, "recu"]], c));
    refused(`${n} : relance`, await remind([s1], {}, c)); refused(`${n} : WhatsApp`, await c.rpc("whatsapp_reminder", { p_student: s2, p_parent: A.parents[2].id }));
    refused(`${n} : statuts`, await c.rpc("document_status", { p_school: A.id }));
    for (const x of ["required_documents", "student_documents", "document_reminders"]) none(`${n} : ${x}`, await c.from(x).select("*").eq("school_id", A.id));
    refused(`${n} : ajouter une pièce`, await c.from("required_documents").insert({ ...A.sid, label: "Intrus" }));
  }
  refused("B relance un élève de A depuis son école", await remind([s1], {}, B.admin, B.id), /autre établissement/);
  refused("niveau d'une autre école", await B.admin.from("required_documents").insert({ ...B.sid, label: "X1", level_id: A.l1.id }), /autre établissement/);
  refused("pointage direct sans fonction", await A.admin.from("student_documents").insert({ ...A.sid, student_id: s1, document_id: birth.id, status: "recu", academic_year_id: A.year.id }));
  refused("fonction interne fermée", await A.admin.rpc("document_message", { p_student: s1, p_deadline: null }));
  refused("fonction interne fermée (lignes)", await A.admin.rpc("document_lines", { p_school: B.id }));
  must(await svc.from("schools").update({ status: "suspendu" }).eq("id", A.id), "suspendre");
  refused("école suspendue", await A.admin.rpc("document_overview", { p_school: A.id }));
} catch (e) { ko++; console.log("  ✗ ARRÊT :", e.message); } finally {
  for (const x of ["class_subjects", "enrollments", "classes"]) await svc.from(x).delete().in("school_id", schools);
  const { error } = await svc.from("schools").delete().in("id", schools);
  if (error) { ko++; console.log("nettoyage :", error.message); }
  await Promise.all(users.map((id) => svc.auth.admin.deleteUser(id)));
}
console.log(`\nRésultat : ${ok} réussis, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
