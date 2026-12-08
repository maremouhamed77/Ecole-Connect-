// =====================================================================
// ÉcoleConnect — Établissement de DÉMONSTRATION « UNIPRO »
// Usage : node --env-file=.env.local scripts/seed-unipro.mjs  (après seed-demo.mjs)
// Structure inspirée des filières publiées par l'établissement (unipro.sn).
// Toutes les personnes (étudiants, enseignants, parents) sont FICTIVES.
// Logo et couleurs : à renseigner dans Paramètres > Identité visuelle
// (ou via --logo=chemin.png --primary=#RRGGBB --secondary=#RRGGBB).
// =====================================================================
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const PASSWORD = "Demo2026!";
const DOMAIN = "demo.ecoleconnect.test";
const CODE = "DEMO-UNIPRO";
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];

const check = (res, what) => { if (res.error) throw new Error(`${what} : ${res.error.message}`); return res.data; };
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const NOMS = ["Diop","Ndiaye","Fall","Sow","Ba","Gueye","Diallo","Sy","Faye","Mbaye","Sarr","Cissé","Thiam","Seck","Kane","Niang","Diouf","Camara","Touré","Sall","Wade","Dieng","Lô","Mbengue"];
const PF = ["Awa","Fatou","Aminata","Mariama","Khady","Ndeye","Astou","Coumba","Aïssatou","Bineta","Rokhaya","Seynabou","Adja","Dior","Yacine"];
const PM = ["Moussa","Mamadou","Ibrahima","Cheikh","Abdoulaye","Ousmane","Modou","Pape","Serigne","Alioune","Babacar","Lamine","Assane","Omar","Saliou"];

async function user(email, full_name, username) {
  return check(await db.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name, username } }), email).user.id;
}
const member = async (school_id, user_id, role, staff_title = null) =>
  check(await db.from("memberships").insert({ school_id, user_id, role, staff_title }), "membership");

async function main() {
  // Nettoyage (idempotent)
  const { data } = await db.auth.admin.listUsers({ perPage: 1000 });
  for (const u of data.users.filter((u) => u.email?.startsWith("unipro.") && u.email.endsWith("@" + DOMAIN))) await db.auth.admin.deleteUser(u.id);
  check(await db.from("schools").delete().eq("code", CODE), "nettoyage");

  const plan = check(await db.from("plans").select("id").eq("code", "grand").single(), "formule");
  const school = check(await db.from("schools").insert({
    name: "UNIPRO", code: CODE, city: "Dakar", address: "Sicap Mermoz", school_type: "superieur",
    status: "essai", plan_id: plan.id, trial_ends_on: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10),
    email: `unipro.contact@${DOMAIN}`, is_demo: true, period_type: "semestre", use_ranking: false,
    onboarding_done: true, onboarding_step: 10,
    brand_primary: arg("primary") ?? "#2563EB", brand_secondary: arg("secondary") ?? "#0B2545",
  }).select().single(), "école");
  const S = school.id;
  if (arg("logo")) {
    const f = arg("logo");
    check(await db.from("school_logos").insert({ school_id: S, mime: f.endsWith(".jpg") || f.endsWith(".jpeg") ? "image/jpeg" : "image/png", data: readFileSync(f).toString("base64") }), "logo");
  }

  const year = check(await db.from("academic_years").insert({ school_id: S, label: "2026-2027", starts_on: "2026-10-01", ends_on: "2027-07-31", is_current: true }).select().single(), "année");
  const levels = check(await db.from("levels").insert(["Licence 1", "Licence 2", "Licence 3", "Master 1"].map((name, i) => ({ school_id: S, name, sort_order: i + 1 }))).select(), "niveaux");
  const lv = Object.fromEntries(levels.map((l) => [l.name, l.id]));
  const FILIERES = [
    ["GI", "Génie Informatique"], ["GC", "Génie Civil"], ["MAE", "Management & Administration des Entreprises"],
    ["BFA", "Banque Finance Assurance"], ["CG", "Comptabilité – Gestion"], ["TL", "Transport Logistique"],
    ["GRH", "Gestion des ressources humaines"], ["CI", "Commerce International"],
  ];
  const series = check(await db.from("series").insert(FILIERES.map(([code, name]) => ({ school_id: S, code, name }))).select(), "filières");
  const se = Object.fromEntries(series.map((s) => [s.code, s.id]));

  const SUBJ = [
    ["ALGO", "Algorithmique et programmation"], ["BDD", "Bases de données"], ["RES", "Réseaux informatiques"], ["WEB", "Développement web"],
    ["MATH", "Mathématiques"], ["RDM", "Résistance des matériaux"], ["DAO", "Dessin assisté par ordinateur"], ["TOPO", "Topographie"],
    ["CPTA", "Comptabilité générale"], ["FIN", "Finance d'entreprise"], ["DRT", "Droit des affaires"], ["ECO", "Économie générale"],
    ["MKT", "Marketing"], ["GRH", "Gestion des ressources humaines"], ["LOG", "Logistique et supply chain"], ["ANG", "Anglais professionnel"],
    ["COM", "Techniques de communication"], ["STAT", "Statistiques"], ["ALT", "Projet en entreprise (alternance)"],
  ];
  const subjects = check(await db.from("subjects").insert(SUBJ.map(([code, name]) => ({ school_id: S, code, name }))).select(), "matières");
  const su = Object.fromEntries(subjects.map((s) => [s.code, s.id]));

  const TEACH = [
    ["Ousmane", "Ndiaye", "M", "Informatique", ["ALGO", "BDD", "WEB"]], ["Aminata", "Sow", "F", "Réseaux", ["RES"]],
    ["Cheikh", "Fall", "M", "Génie civil", ["RDM", "DAO", "TOPO"]], ["Mariama", "Ba", "F", "Mathématiques", ["MATH", "STAT"]],
    ["Abdoulaye", "Sarr", "M", "Comptabilité", ["CPTA", "FIN"]], ["Khady", "Gueye", "F", "Anglais", ["ANG", "COM"]],
    ["Serigne", "Mbaye", "M", "Droit et économie", ["DRT", "ECO"]], ["Rokhaya", "Diallo", "F", "Management", ["MKT", "GRH", "LOG", "ALT"]],
  ];
  const T = {};
  for (let i = 0; i < TEACH.length; i++) {
    const [fn, ln, g, spec, subs] = TEACH[i];
    let user_id = null;
    if (i === 0) { user_id = await user(`unipro.enseignant@${DOMAIN}`, `${fn} ${ln}`, "unipro.enseignant"); await member(S, user_id, "teacher"); }
    const t = check(await db.from("teachers").insert({ school_id: S, user_id, matricule: `${CODE}-ENS-${String(i + 1).padStart(3, "0")}`,
      first_name: fn, last_name: ln, gender: g, specialty: spec, hired_on: "2021-10-01",
      email: `unipro.${fn}.${ln}@${DOMAIN}`.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "") }).select().single(), "enseignant");
    for (const s of subs) T[s] = t.id;
  }

  const CLASSES = [
    ["L1 Génie Informatique", "Licence 1", "GI", { ALGO: 5, MATH: 4, BDD: 3, WEB: 3, ANG: 2, COM: 2 }],
    ["L2 Génie Informatique", "Licence 2", "GI", { ALGO: 4, BDD: 4, RES: 4, WEB: 4, STAT: 2, ANG: 2, ALT: 3 }],
    ["L1 Génie Civil", "Licence 1", "GC", { MATH: 5, RDM: 4, DAO: 3, TOPO: 3, ANG: 2, COM: 2 }],
    ["L1 Banque Finance Assurance", "Licence 1", "BFA", { CPTA: 4, FIN: 4, ECO: 3, MATH: 3, DRT: 2, ANG: 2 }],
    ["L2 Comptabilité – Gestion", "Licence 2", "CG", { CPTA: 5, FIN: 4, DRT: 3, STAT: 3, ANG: 2, ALT: 3 }],
    ["L3 Management des Entreprises", "Licence 3", "MAE", { MKT: 4, GRH: 4, FIN: 3, DRT: 3, ANG: 2, ALT: 4 }],
    ["L2 Transport Logistique", "Licence 2", "TL", { LOG: 5, ECO: 3, DRT: 3, STAT: 3, ANG: 2, ALT: 3 }],
    ["M1 Ressources Humaines", "Master 1", "GRH", { GRH: 5, DRT: 4, COM: 3, STAT: 2, ANG: 2, ALT: 4 }],
  ];
  const classes = check(await db.from("classes").insert(CLASSES.map(([name, level, serie], i) => ({
    school_id: S, academic_year_id: year.id, level_id: lv[level], series_id: se[serie], name, room: `Salle ${101 + i}`, capacity: 40,
  }))).select(), "classes");
  const cs = [];
  for (const c of classes) for (const [code, coefficient] of Object.entries(CLASSES.find((d) => d[0] === c.name)[3]))
    cs.push({ school_id: S, class_id: c.id, subject_id: su[code], teacher_id: T[code], coefficient });
  check(await db.from("class_subjects").insert(cs), "matières de classe");

  let n = 0; const all = [];
  for (const c of classes) {
    const base = c.name.startsWith("L1") ? 2006 : c.name.startsWith("L2") ? 2005 : c.name.startsWith("L3") ? 2004 : 2002;
    const nb = 14 + Math.floor(rnd() * 10);
    for (let i = 0; i < nb; i++) {
      n++;
      const g = rnd() < 0.5 ? "F" : "M";
      const st = check(await db.from("students").insert({
        school_id: S, matricule: `UP26-${String(n).padStart(4, "0")}`, first_name: g === "F" ? pick(PF) : pick(PM), last_name: pick(NOMS), gender: g,
        birth_date: `${base}-${String(1 + Math.floor(rnd() * 12)).padStart(2, "0")}-${String(1 + Math.floor(rnd() * 28)).padStart(2, "0")}`,
        birth_place: pick(["Dakar", "Pikine", "Rufisque", "Thiès", "Saint-Louis", "Kaolack", "Ziguinchor", "Mbour"]),
        address: pick(["Mermoz", "Sacré-Cœur", "Point E", "Liberté 6", "Ouakam", "Grand Yoff", "Parcelles Assainies"]) + ", Dakar",
      }).select().single(), "étudiant");
      all.push({ ...st, class_id: c.id });
      check(await db.from("enrollments").insert({ school_id: S, student_id: st.id, class_id: c.id, academic_year_id: year.id,
        kind: c.name.startsWith("L1") ? "inscription" : "reinscription" }), "inscription");
    }
  }

  const dir = await user(`unipro.direction@${DOMAIN}`, "Direction UNIPRO (démo)", "unipro.direction");
  await member(S, dir, "admin", "Direction des études");
  const sco = await user(`unipro.scolarite@${DOMAIN}`, "Scolarité UNIPRO (démo)", "unipro.scolarite");
  await member(S, sco, "admin", "Service scolarité");

  // Un étudiant et un parent fictifs avec compte
  const gi = classes.find((c) => c.name === "L2 Génie Informatique");
  const st = all.find((s) => s.class_id === gi.id);
  check(await db.from("students").update({ first_name: "Aïssatou", last_name: "Ndiaye", gender: "F" }).eq("id", st.id), "étudiante");
  const eu = await user(`unipro.etudiant@${DOMAIN}`, "Aïssatou Ndiaye", "unipro.etudiant");
  await member(S, eu, "student");
  check(await db.from("students").update({ user_id: eu, email: `unipro.etudiant@${DOMAIN}` }).eq("id", st.id), "lien étudiant");
  const pu = await user(`unipro.parent@${DOMAIN}`, "Moustapha Ndiaye", "unipro.parent");
  await member(S, pu, "parent");
  const p = check(await db.from("parents").insert({ school_id: S, user_id: pu, first_name: "Moustapha", last_name: "Ndiaye", email: `unipro.parent@${DOMAIN}`, profession: "Fonctionnaire" }).select().single(), "parent");
  check(await db.from("student_parents").insert({ student_id: st.id, parent_id: p.id, relationship: "père" }), "lien parent");

  console.log(`UNIPRO (démo) créé : ${classes.length} classes, ${n} étudiants fictifs. Comptes : unipro.direction / unipro.enseignant / unipro.etudiant / unipro.parent — mot de passe ${PASSWORD}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
