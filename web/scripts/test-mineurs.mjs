// Élève mineur : identifiant et compte remis seulement à la demande d'un parent/tuteur. Règles, contournements, droits.
// Crée puis supprime ses propres écoles : base LOCALE uniquement.
// Usage : node --env-file=.env.local scripts/test-mineurs.mjs
import { createClient } from "@supabase/supabase-js";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!/127\.0\.0\.1|localhost/.test(URL_ ?? "")) { console.error("Refusé : ce script ne s'exécute que sur une base locale."); process.exit(2); }
const client = (key = ANON) => createClient(URL_, key, { auth: { persistSession: false } });
const svc = client(process.env.SUPABASE_SERVICE_ROLE_KEY);
const run = Date.now().toString(36), PWD = "Mineur2026!", users = [], schools = [];
let ok = 0, ko = 0;
const t = (name, cond, info = "") => { if (cond) { ok++; console.log("  ✓", name); } else { ko++; console.log("  ✗ ÉCHEC :", name, JSON.stringify(info)); } };
const must = ({ data, error }, what) => { if (error) throw new Error(`${what} : ${error.message}`); return data; };
const REFUS = /demande d'un parent\/tuteur/;
const ago = (years, days = 0) => { const d = new Date(); d.setUTCFullYear(d.getUTCFullYear() - years); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };

async function account(tag, school_id, role) {
  const email = `${tag}.${run}@mineur.example`.toLowerCase();
  const { user } = must(await svc.auth.admin.createUser({ email, password: PWD, email_confirm: true, user_metadata: { full_name: tag } }), "compte");
  users.push(user.id); must(await svc.from("memberships").insert({ school_id, user_id: user.id, role }), "accès");
  const c = client(); must(await c.auth.signInWithPassword({ email, password: PWD }), "connexion"); return { c, id: user.id };
}
async function school(tag, school_type = "lycee") {
  const s = must(await svc.from("schools").insert({ name: `École ${tag}`, code: `MIN-${tag}-${run}`.toUpperCase().slice(0, 20), school_type }).select().single(), "école");
  schools.push(s.id);
  const { c } = await account("dir" + tag, s.id, "admin"), sid = s.id;
  const one = async (table, row) => must(await c.from(table).insert({ school_id: sid, first_name: "Awa", last_name: tag, ...row }).select().single(), table);
  const no = async (id) => must(await c.rpc("family_login_ids", { p_school: sid, p_students: [id] }), "identifiants")[0];
  const newUser = async (name) => { const [r] = must(await c.rpc("school_create_login", { p_school: sid, p_email: `${name}.${run}@comptes.ecoleconnect.invalid`, p_password: PWD, p_full_name: name, p_username: `${name}${run}`, p_civility: null }), "compte"); users.push(r.user_id); return r.user_id; };
  return { id: sid, c, one, no, newUser };
}
try {
  const [A, B, U] = await Promise.all([school("A"), school("B"), school("U", "superieur")]);
  const [minor, unknown, major, eve, etu] = await Promise.all([A.one("students", { birth_date: ago(12) }), A.one("students", {}), A.one("students", { birth_date: ago(18) }), A.one("students", { birth_date: ago(18, 1) }), U.one("students", { birth_date: ago(17) })]);
  const mum = await A.one("parents", { first_name: "Aminata", last_name: "Essai", phone: "77" }), other = await A.one("parents", { first_name: "Inconnu" });
  must(await A.c.from("student_parents").insert({ student_id: minor.id, parent_id: mum.id, relationship: "mère" }), "lien");

  const m0 = await A.no(minor.id);
  t("mineur sans demande : identifiant élève retenu, identifiant parent/tuteur donné", m0.student_no === null && /^PAR-/.test(m0.parent_no), m0);
  t("sans date de naissance : considéré comme mineur", (await A.no(unknown.id)).student_no === null);
  t("18 ans aujourd'hui : identifiant donné", /^ELV-/.test((await A.no(major.id)).student_no));
  t("18 ans demain : encore mineur", (await A.no(eve.id)).student_no === null);
  t("après le bac : pas concerné, même à 17 ans", /^ETU-/.test((await U.no(etu.id)).student_no));

  const uid = await A.newUser("eleve");
  let r = await A.c.from("students").update({ user_id: uid }).eq("id", minor.id); t("ouvrir le compte sans demande est refusé par la base", REFUS.test(r.error?.message ?? ""), r);
  r = await A.c.from("students").insert({ school_id: A.id, first_name: "X", last_name: "Y", user_id: uid }); t("créer une fiche déjà reliée à un compte aussi", REFUS.test(r.error?.message ?? ""), r);
  const ask = (c, row) => c.from("student_access_requests").insert({ school_id: A.id, student_id: minor.id, parent_id: mum.id, channel: "sur place", ...row }).select().single();
  r = await ask(A.c, { parent_id: other.id }); t("demande d'une personne non rattachée à l'élève : refusée", !!r.error, r);
  r = await ask(A.c, { requested_on: ago(0, 1) }); t("demande datée du futur : refusée", /futur/.test(r.error?.message ?? ""), r);
  r = await ask(A.c, { channel: "rumeur" }); t("moyen inconnu : refusé", r.error?.code === "23514", r);
  r = await ask(B.c, {}); t("une autre école ne peut pas enregistrer de demande", !!r.error, r);
  r = await ask(B.c, { school_id: B.id }); t("même en indiquant sa propre école", !!r.error, r);
  const [tutor, prof] = await Promise.all([account("mere", A.id, "parent"), account("prof", A.id, "teacher")]);
  must(await svc.from("parents").update({ user_id: tutor.id }).eq("id", mum.id), "compte mère");
  t("ni un enseignant ni un parent/tuteur ne l'enregistre à la place de l'école", !!(await ask(prof.c, {})).error && !!(await ask(tutor.c, {})).error);

  const q = must(await ask(A.c, { requester: "Faux nom", recorded_by: tutor.id }), "demande");
  t("le demandeur et son lien viennent de la base", q.requester === "Aminata ESSAI (mère)" && q.recorded_by !== tutor.id, q);
  t("l'identifiant est alors donné", /^ELV-/.test((await A.no(minor.id)).student_no));
  t("une seule demande par élève", (await ask(A.c, {})).error?.code === "23505");
  must(await A.c.from("memberships").insert({ school_id: A.id, user_id: uid, role: "student" }), "accès");
  r = await A.c.from("students").update({ user_id: uid }).eq("id", minor.id); t("et le compte s'ouvre", !r.error, r);
  const reset = () => A.c.rpc("school_reset_password", { p_school: A.id, p_user: uid, p_password: "Nouveau2026!" });
  r = await reset(); t("nouveau mot de passe possible", !r.error, r);
  t("demande visible par l'administration seulement", !must(await prof.c.from("student_access_requests").select(), "x").length && !must(await tutor.c.from("student_access_requests").select(), "x").length && !must(await B.c.from("student_access_requests").select(), "x").length);
  t("une demande ne se modifie pas", !!(await A.c.from("student_access_requests").update({ channel: "par écrit" }).eq("id", q.id)).error);
  const logs = must(await A.c.from("audit_logs").select("action").eq("entity", "student_access_requests"), "journal"); t("demande inscrite au journal", logs.length === 1, logs);

  must(await A.c.from("student_parents").delete().eq("student_id", minor.id).eq("parent_id", mum.id), "retrait");
  t("tuteur retiré : sa demande tombe, l'identifiant est de nouveau retenu", (await A.no(minor.id)).student_no === null);
  r = await reset(); t("et le nouveau mot de passe est refusé", REFUS.test(r.error?.message ?? ""), r);
  const login = must(await client().rpc("login_lookup", { p_login: m0.parent_no.replace("PAR", "ELV"), p_password: "Nouveau2026!" }), "connexion"); t("le compte déjà ouvert continue de fonctionner", !!login?.email, login);
  const mail = must(await A.c.rpc("school_reset_password", { p_school: A.id, p_user: tutor.id, p_password: "Parent2026!" }), "mot de passe du parent"); t("mot de passe d'un parent/tuteur : pas concerné", mail === null);
} catch (e) { ko++; console.error("Arrêt :", e.message); } finally {
  for (const id of schools) await svc.from("schools").delete().eq("id", id);
  for (const id of users) await svc.auth.admin.deleteUser(id);
}
console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
