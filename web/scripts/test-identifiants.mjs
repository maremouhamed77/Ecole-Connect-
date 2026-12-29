// Numéro automatique des élèves : suite, numéros de l'école, doublons, ajouts simultanés, droits.
// Crée puis supprime ses propres écoles : base LOCALE uniquement.
// Usage : node --env-file=.env.local scripts/test-identifiants.mjs
import { createClient } from "@supabase/supabase-js";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!/127\.0\.0\.1|localhost/.test(URL_ ?? "")) { console.error("Refusé : ce script ne s'exécute que sur une base locale."); process.exit(2); }
const client = (key = ANON) => createClient(URL_, key, { auth: { persistSession: false } });
const svc = client(process.env.SUPABASE_SERVICE_ROLE_KEY);
const run = Date.now().toString(36), PWD = "Numero2026!", users = [], schools = [];
let ok = 0, ko = 0;
const t = (name, cond, info = "") => { if (cond) { ok++; console.log("  ✓", name); } else { ko++; console.log("  ✗ ÉCHEC :", name, JSON.stringify(info)); } };
const must = ({ data, error }, what) => { if (error) throw new Error(`${what} : ${error.message}`); return data; };

async function school(tag, school_type = "lycee") {
  const s = must(await svc.from("schools").insert({ name: `École ${tag}`, code: `NUM-${tag}-${run}`.toUpperCase().slice(0, 20), school_type }).select().single(), "école");
  schools.push(s.id);
  const email = `dir${tag}.${run}@num.example`.toLowerCase();
  const { user } = must(await svc.auth.admin.createUser({ email, password: PWD, email_confirm: true, user_metadata: { full_name: tag } }), "compte");
  users.push(user.id);
  must(await svc.from("memberships").insert({ school_id: s.id, user_id: user.id, role: "admin" }), "accès");
  const c = client(); must(await c.auth.signInWithPassword({ email, password: PWD }), "connexion");
  const { code } = must(await svc.from("school_codes").select("code").eq("school_id", s.id).single(), "code");
  const add = (matricule) => c.from("students").insert({ school_id: s.id, first_name: "Awa", last_name: tag, ...(matricule === undefined ? {} : { matricule }) }).select("id, matricule").single();
  return { id: s.id, c, code, add, no: async (m) => must(await add(m), "ajout").matricule };
}
try {
  const [A, B, U] = await Promise.all([school("A"), school("B"), school("U", "superieur")]);
  t("premier élève sans numéro : 0001", await A.no() === "0001");
  t("numéro vide ou fait d'espaces : le suivant", await A.no("") === "0002" && await A.no("  ") === "0003");
  t("chaque école a sa propre suite", await B.no() === "0001");
  t("un numéro de l'école est gardé tel quel", await A.no("2026-0145") === "2026-0145");
  t("la suite n'est pas dérangée par ce numéro", await A.no() === "0004");
  t("la suite continue après le plus grand numéro saisi", await A.no("0457") === "0457" && await A.no() === "0458");
  must(await A.c.from("students").delete().eq("school_id", A.id).eq("matricule", "0458"), "suppression");
  t("un numéro supprimé ne sert jamais à un autre élève", await A.no() === "0459");
  must(await B.add("00-02"), "ajout"); t("un numéro équivalent déjà pris est sauté", await B.no() === "0003");
  await A.no("A-12");
  for (const m of ["A12", "a 12", "A-12", "a.1-2"]) { const r = await A.add(m); t(`A-12 déjà pris : « ${m} » refusé`, r.error?.code === "23505", r); }
  t("le même numéro reste permis dans une autre école", await B.no("A12") === "A12");
  const bad = await A.add("---"); t("un numéro sans chiffre ni lettre est refusé", /au moins un chiffre/.test(bad.error?.message ?? ""), bad);
  const many = await Promise.all(Array.from({ length: 25 }, () => A.add()));
  t("25 ajouts simultanés : 25 numéros différents, aucun échec", many.every((r) => !r.error) && new Set(many.map((r) => r.data.matricule)).size === 25, many.find((r) => r.error)?.error);

  const s = must(await A.add(), "ajout");
  must(await A.c.from("students").update({ birth_date: "2000-01-01" }).eq("id", s.id), "majeur"); // élèves mineurs : voir test-mineurs.mjs
  const [ids] = must(await A.c.rpc("family_login_ids", { p_school: A.id, p_students: [s.id] }), "identifiants");
  t("identifiants élève et parent prêts dès l'ajout", ids.student_no === `ELV-${A.code}-${s.matricule}` && ids.parent_no === `PAR-${A.code}-${s.matricule}`, ids);
  const e = must(await U.add(), "ajout"), [eid] = must(await U.c.rpc("family_login_ids", { p_school: U.id, p_students: [e.id] }), "identifiants");
  t("après le bac : identifiant étudiant", eid.student_no === `ETU-${U.code}-0001`, eid);
  const up = must(await A.c.from("students").update({ matricule: "" }).eq("id", s.id).select().single(), "modification");
  t("effacer le numéro d'une fiche garde l'ancien", up.matricule === s.matricule);
  const dup = await A.c.from("students").update({ matricule: "a12" }).eq("id", s.id); t("modifier vers un numéro déjà pris est refusé", dup.error?.code === "23505", dup);

  const before = await B.no(), intrus = await A.c.from("students").insert({ school_id: B.id, first_name: "X", last_name: "Y" });
  t("une autre école ne peut pas ajouter d'élève", !!intrus.error);
  t("et ne consomme pas de numéro", Number(await B.no()) === Number(before) + 1);
  t("compteur invisible et numéro non demandable", !!(await A.c.from("student_counters").select("*")).error && !!(await A.c.rpc("next_student_no", { p_school: A.id })).error);
} catch (e) { ko++; console.error("Arrêt :", e.message); } finally {
  for (const id of schools) await svc.from("schools").delete().eq("id", id);
  for (const id of users) await svc.auth.admin.deleteUser(id);
}
console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
