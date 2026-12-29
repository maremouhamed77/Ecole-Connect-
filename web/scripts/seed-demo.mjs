// =====================================================================
// ÉcoleConnect — Données de DÉMONSTRATION (fictives)
// Usage : node --env-file=.env.local scripts/seed-demo.mjs
// Tous les comptes utilisent le domaine fictif @demo.ecoleconnect.test
// et les établissements sont marqués is_demo = true.
// =====================================================================
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Variables Supabase manquantes");
const db = createClient(url, key, { auth: { persistSession: false } });
const PASSWORD = "Demo2026!";
const DOMAIN = "demo.ecoleconnect.test";

function check(res, what) {
  if (res.error) throw new Error(`${what} : ${res.error.message}`);
  return res.data;
}

// Générateur pseudo-aléatoire déterministe (mêmes données à chaque exécution)
let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];

const NOMS = ["Diop","Ndiaye","Fall","Sow","Ba","Gueye","Diallo","Sy","Faye","Mbaye","Sarr","Cissé","Thiam","Seck","Kane","Niang","Diouf","Camara","Touré","Sall","Wade","Dieng","Lô","Mbengue"];
const PRENOMS_F = ["Awa","Fatou","Aminata","Mariama","Khady","Ndeye","Astou","Coumba","Aïssatou","Bineta","Rokhaya","Seynabou","Adja","Dior","Yacine"];
const PRENOMS_M = ["Moussa","Mamadou","Ibrahima","Cheikh","Abdoulaye","Ousmane","Modou","Pape","Serigne","Alioune","Babacar","Lamine","Assane","Omar","Saliou"];

async function wipeDemo() {
  // Supprime les anciens comptes et établissements de démo (idempotent)
  const { data } = await db.auth.admin.listUsers({ perPage: 1000 });
  for (const u of data.users.filter((u) => u.email?.endsWith("@" + DOMAIN))) {
    await db.auth.admin.deleteUser(u.id);
  }
  check(await db.from("schools").delete().eq("is_demo", true), "nettoyage écoles");
}

async function user(email, fullName, username) {
  const data = check(
    await db.auth.admin.createUser({
      email, password: PASSWORD, email_confirm: true,
      user_metadata: { full_name: fullName, username },
    }),
    `création ${email}`,
  );
  return data.user.id;
}

async function member(school_id, user_id, role, staff_title = null) {
  check(await db.from("memberships").insert({ school_id, user_id, role, staff_title }), "membership");
}

async function buildSchool({ name, code, city, address, adminEmail, adminName, withAccounts, nbPerClass }) {
  const plan = check(await db.from("plans").select("id").eq("code", "moyen").single(), "plan");
  const today = new Date();
  const trialEnd = new Date(today.getTime() + 30 * 864e5).toISOString().slice(0, 10);
  const school = check(await db.from("schools").insert({
    name, code, city, address, school_type: "lycee", status: "essai", plan_id: plan.id,
    trial_ends_on: trialEnd, phone: "+221 33 000 00 00", email: `contact@${DOMAIN}`, is_demo: true,
  }).select().single(), "école");
  const S = school.id;

  const year = check(await db.from("academic_years").insert({
    school_id: S, label: "2026-2027", starts_on: "2026-10-01", ends_on: "2027-07-31", is_current: true,
  }).select().single(), "année");

  const levels = check(await db.from("levels").insert([
    { school_id: S, name: "Seconde", sort_order: 1 },
    { school_id: S, name: "Première", sort_order: 2 },
    { school_id: S, name: "Terminale", sort_order: 3 },
  ]).select(), "niveaux");
  const lv = Object.fromEntries(levels.map((l) => [l.name, l.id]));

  const series = check(await db.from("series").insert([
    { school_id: S, code: "L", name: "Littéraire (Seconde)" },
    { school_id: S, code: "S", name: "Scientifique (Seconde)" },
    { school_id: S, code: "L2", name: "Littéraire L2" },
    { school_id: S, code: "S1", name: "Scientifique S1" },
    { school_id: S, code: "S2", name: "Scientifique S2" },
  ]).select(), "séries");
  const se = Object.fromEntries(series.map((s) => [s.code, s.id]));

  const subjects = check(await db.from("subjects").insert([
    ["FR", "Français"], ["MATH", "Mathématiques"], ["PC", "Sciences physiques"], ["SVT", "SVT"],
    ["HG", "Histoire-Géographie"], ["ANG", "Anglais"], ["PHILO", "Philosophie"], ["ESP", "Espagnol"], ["EPS", "EPS"],
  ].map(([code, n]) => ({ school_id: S, code, name: n }))).select(), "matières");
  const su = Object.fromEntries(subjects.map((s) => [s.code, s.id]));

  const classDefs = [
    { name: "2nde S", level: "Seconde", serie: "S", room: "Salle 1" },
    { name: "2nde L", level: "Seconde", serie: "L", room: "Salle 2" },
    { name: "1ère S1", level: "Première", serie: "S1", room: "Salle 3" },
    { name: "1ère L2", level: "Première", serie: "L2", room: "Salle 4" },
    { name: "Tle S2", level: "Terminale", serie: "S2", room: "Labo 1" },
    { name: "Tle L2", level: "Terminale", serie: "L2", room: "Salle 6" },
  ];
  const classes = check(await db.from("classes").insert(classDefs.map((c) => ({
    school_id: S, academic_year_id: year.id, level_id: lv[c.level], series_id: se[c.serie],
    name: c.name, room: c.room, capacity: 45,
  }))).select(), "classes");

  // Enseignants
  const teacherDefs = [
    ["Ousmane", "Ndiaye", "M", "Mathématiques"], ["Aminata", "Sow", "F", "Français"],
    ["Cheikh", "Fall", "M", "Sciences physiques"], ["Mariama", "Ba", "F", "SVT"],
    ["Abdoulaye", "Sarr", "M", "Histoire-Géographie"], ["Khady", "Gueye", "F", "Anglais"],
    ["Serigne", "Mbaye", "M", "Philosophie"], ["Rokhaya", "Diallo", "F", "Espagnol"], ["Lamine", "Faye", "M", "EPS"], ["Pape", "Seck", "M", "Mathématiques (Seconde)"],
  ];
  const teachers = [];
  for (let i = 0; i < teacherDefs.length; i++) {
    const [fn, ln, g, spec] = teacherDefs[i];
    let user_id = null;
    if (withAccounts && i === 0) {
      user_id = await user(`prof.maths@${DOMAIN}`, `${fn} ${ln}`, "prof.maths");
      await member(S, user_id, "teacher");
    }
    teachers.push(check(await db.from("teachers").insert({
      school_id: S, user_id, matricule: `${code}-ENS-${String(i + 1).padStart(3, "0")}`,
      first_name: fn, last_name: ln, gender: g, specialty: spec,
      email: `${fn.toLowerCase()}.${ln.toLowerCase()}@${DOMAIN}`.normalize("NFD").replace(/[̀-ͯ]/g, ""),
      phone: `+221 77 000 ${String(10 + i).padStart(2, "0")} ${String(20 + i).padStart(2, "0")}`,
      hired_on: "2020-10-01",
    }).select().single(), "enseignant"));
  }
  const T = Object.fromEntries(teachers.map((t) => [t.specialty, t.id]));

  // Coefficients selon la série (configurables ensuite dans l'interface)
  const coefs = {
    S: { FR: 3, MATH: 4, PC: 4, SVT: 4, HG: 2, ANG: 2, ESP: 2, EPS: 1 },
    L: { FR: 4, MATH: 2, PC: 2, SVT: 2, HG: 3, ANG: 3, ESP: 3, EPS: 1 },
    S1: { FR: 3, MATH: 6, PC: 6, SVT: 2, HG: 2, ANG: 2, PHILO: 2, EPS: 1 },
    S2: { FR: 3, MATH: 5, PC: 6, SVT: 6, HG: 2, ANG: 2, PHILO: 2, EPS: 1 },
    L2: { FR: 5, MATH: 2, SVT: 2, HG: 4, ANG: 4, PHILO: 5, ESP: 3, EPS: 1 },
  };
  const subjTeacher = { FR: "Français", MATH: "Mathématiques", PC: "Sciences physiques", SVT: "SVT", HG: "Histoire-Géographie", ANG: "Anglais", PHILO: "Philosophie", ESP: "Espagnol", EPS: "EPS" };
  const cs = [];
  for (const c of classes) {
    const serie = classDefs.find((d) => d.name === c.name).serie;
    for (const [code_, coef] of Object.entries(coefs[serie])) {
      const tKey = code_ === "MATH" && serie.length === 1 ? "Mathématiques (Seconde)" : subjTeacher[code_];
      cs.push({ school_id: S, class_id: c.id, subject_id: su[code_], teacher_id: T[tKey], coefficient: coef });
    }
  }
  check(await db.from("class_subjects").insert(cs), "matières de classe");

  // Élèves + parents
  let n = 0;
  const allStudents = [];
  for (const c of classes) {
    const ageBase = c.name.startsWith("2nde") ? 2010 : c.name.startsWith("1ère") ? 2009 : 2008;
    for (let i = 0; i < nbPerClass; i++) {
      n++;
      const g = rnd() < 0.5 ? "F" : "M";
      const st = check(await db.from("students").insert({
        school_id: S, matricule: `${code}-${String(n).padStart(4, "0")}`,
        first_name: g === "F" ? pick(PRENOMS_F) : pick(PRENOMS_M), last_name: pick(NOMS), gender: g,
        birth_date: `${ageBase}-${String(1 + Math.floor(rnd() * 12)).padStart(2, "0")}-${String(1 + Math.floor(rnd() * 28)).padStart(2, "0")}`,
        birth_place: pick(["Dakar", "Pikine", "Guédiawaye", "Rufisque", "Thiès", "Saint-Louis", "Kaolack", "Ziguinchor"]),
        address: pick(["Médina", "Plateau", "Grand Yoff", "Parcelles Assainies", "Liberté 6", "HLM", "Ouakam", "Sicap"]) + ", Dakar",
      }).select().single(), "élève");
      allStudents.push({ ...st, class_id: c.id });
      check(await db.from("enrollments").insert({
        school_id: S, student_id: st.id, class_id: c.id, academic_year_id: year.id,
        kind: c.name.startsWith("2nde") ? "inscription" : "reinscription",
      }), "inscription");
    }
  }

  // Admin
  const adminId = await user(adminEmail, adminName, adminEmail.split("@")[0]);
  await member(S, adminId, "admin", "Proviseur");

  if (withAccounts) {
    const secId = await user(`secretariat@${DOMAIN}`, "Mariama Ba", "secretariat");
    await member(S, secId, "admin", "Secrétariat");

    // Famille Diop : 2 enfants (Tle S2 et 2nde S), un compte parent, un compte élève
    const tle = classes.find((c) => c.name === "Tle S2");
    const sec = classes.find((c) => c.name === "2nde S");
    const awa = allStudents.find((s) => s.class_id === tle.id);
    const moussa = allStudents.find((s) => s.class_id === sec.id);
    check(await db.from("students").update({ first_name: "Awa", last_name: "Diop", gender: "F" }).eq("id", awa.id), "awa");
    check(await db.from("students").update({ first_name: "Moussa", last_name: "Diop", gender: "M" }).eq("id", moussa.id), "moussa");

    const eleveId = await user(`eleve.awa@${DOMAIN}`, "Awa Diop", "awa.diop");
    await member(S, eleveId, "student");
    check(await db.from("students").update({ user_id: eleveId, email: `eleve.awa@${DOMAIN}` }).eq("id", awa.id), "lien élève");

    const parentUser = await user(`parent.diop@${DOMAIN}`, "Mamadou Diop", "parent.diop");
    await member(S, parentUser, "parent");
    const parent = check(await db.from("parents").insert({
      school_id: S, user_id: parentUser, first_name: "Mamadou", last_name: "Diop",
      phone: "+221 77 000 99 99", email: `parent.diop@${DOMAIN}`, profession: "Commerçant",
    }).select().single(), "parent");
    check(await db.from("student_parents").insert([
      { student_id: awa.id, parent_id: parent.id, relationship: "père" },
      { student_id: moussa.id, parent_id: parent.id, relationship: "père" },
    ]), "liens parent");
  }
  return school;
}

async function main() {
  await wipeDemo();

  // Formules d'abonnement (tarifs indicatifs, modifiables par le Super Administrateur)
  check(await db.from("plans").upsert([
    { code: "petit", name: "Jusqu'à 300 élèves", monthly_price_xof: 50000, max_students: 300, sort_order: 1, highlighted: false,
      description: "Écoles, collèges et petits lycées.",
      features: ["Comptes parents et élèves inclus", "3 comptes administration", "Assistance par e-mail et WhatsApp"] },
    { code: "moyen", name: "De 301 à 1 000 élèves", monthly_price_xof: 150000, max_students: 1000, sort_order: 2, highlighted: true, description: null,
      description: "La plupart des lycées publics et privés.",
      features: ["Comptes parents et élèves inclus", "10 comptes administration", "Assistance par e-mail et WhatsApp", "Formation de l'équipe à distance"] },
    { code: "grand", name: "Plus de 1 000 élèves", monthly_price_xof: 250000, max_students: null, sort_order: 3, highlighted: false,
      description: "Grands lycées, instituts et universités.",
      features: ["Comptes parents et élèves inclus", "Comptes administration illimités", "Assistance par e-mail et WhatsApp", "Formation de l'équipe à distance", "Assistance prioritaire"] },
    { code: "reseau", name: "Réseau d'établissements", monthly_price_xof: null, max_students: null, sort_order: 4, highlighted: false,
      description: "Plusieurs établissements d'un même groupe ou réseau.",
      features: ["Comptes parents et élèves inclus", "Comptes administration illimités", "Assistance par e-mail et WhatsApp", "Formation de l'équipe à distance", "Assistance prioritaire", "Formation sur site"] },
  ], { onConflict: "code" }), "formules");

  const su = await user(`superadmin@${DOMAIN}`, "Super Admin (démo)", "superadmin");
  check(await db.from("profiles").update({ is_super_admin: true }).eq("id", su), "super admin");

  await buildSchool({
    name: "Lycée Démo ÉcoleConnect", code: "DEMO-LYC", city: "Dakar", address: "Avenue Fictive, Plateau",
    adminEmail: `proviseur@${DOMAIN}`, adminName: "Fatou Sall", withAccounts: true, nbPerClass: 12,
  });
  await buildSchool({
    name: "Institut Démo Plateau", code: "DEMO-INST", city: "Dakar", address: "Rue Fictive, Médina",
    adminEmail: `admin2@${DOMAIN}`, adminName: "Ibrahima Kane (Admin démo)", withAccounts: false, nbPerClass: 4,
  });

  // Demandes commerciales de démonstration (fictives) et facture d'exemple
  check(await db.from("leads").delete().like("email", `%@${DOMAIN}`), "nettoyage demandes");
  check(await db.from("leads").insert([
    { kind: "demo", school_name: "Collège Démo des Almadies", contact_name: "Responsable fictif", contact_role: "Principal",
      phone: "+221 77 000 11 11", email: `college.almadies@${DOMAIN}`, student_count: 350, school_type: "college", city: "Dakar", plan_code: null, status: "nouvelle", demo_at: null, message: "Demande fictive (démonstration)." },
    { kind: "inscription", school_name: "Lycée Démo de Thiès", contact_name: "Proviseur fictif", contact_role: "Proviseur",
      phone: "+221 77 000 22 22", email: `lycee.thies@${DOMAIN}`, student_count: 1200, school_type: "lycee", city: "Thiès", plan_code: "grand",
      status: "demo_programmee", demo_at: new Date(Date.now() + 3 * 864e5).toISOString(), message: "Demande fictive (démonstration)." },
  ]), "demandes");
  const { data: lyc } = await db.from("schools").select("id").eq("code", "DEMO-LYC").single();
  check(await db.from("invoices").insert({
    school_id: lyc.id, number: "DEMO-2026-0001", label: "Abonnement Établissement moyen · décembre 2026 (exemple fictif)",
    period_start: "2026-12-01", period_end: "2026-12-31", amount_xof: 30000, due_on: "2026-12-15",
  }), "facture");
  await seedDistance(lyc.id);
  await seedVieScolaire(lyc.id);
  // Awa est déléguée de sa classe, comme dans la démonstration en ligne
  const { data: awa } = await db.from("students").select("id, enrollments(class_id)").eq("school_id", lyc.id).eq("email", `eleve.awa@${DOMAIN}`).single();
  check(await db.from("class_delegates").insert({ school_id: lyc.id, class_id: awa.enrollments[0].class_id, student_id: awa.id }), "déléguée");
  const { error: em } = await db.rpc("demo_modules", { p_school: lyc.id }); // bulletins, frais, messages
  if (em) throw em;
  await db.from("schools").update({ onboarding_done: true, onboarding_step: 10 }).eq("is_demo", true);

  console.log("Données de démonstration créées. Mot de passe de tous les comptes :", PASSWORD);
}

// Enseignement à distance (données fictives) : cours de M. Ndiaye en Tle S2, devoir rendu par Awa
async function seedDistance(S) {
  const { data: t } = await db.from("teachers").select("id, user_id").eq("school_id", S).not("user_id", "is", null).single();
  const { data: cl } = await db.from("classes").select("id").eq("school_id", S).eq("name", "Tle S2").single();
  const { data: su } = await db.from("subjects").select("id").eq("school_id", S).eq("code", "MATH").single();
  const { data: awa } = await db.from("students").select("id").eq("school_id", S).eq("email", `eleve.awa@${DOMAIN}`).single();
  const { data: enr } = await db.from("enrollments").select("student_id").eq("class_id", cl.id);
  const base = { school_id: S, class_id: cl.id, subject_id: su.id, teacher_id: t.id, created_by: t.user_id };
  const now = Date.now(), h = 3600e3;
  const room = (k) => `https://meet.jit.si/EcoleConnect-DEMOLYC-demo${k}`;
  const sessions = check(await db.from("online_sessions").insert([
    { ...base, title: "Révisions : suites numériques", starts_at: new Date(now - 10 * 60e3).toISOString(), duration_min: 60, meeting_url: room("live"), notes: "Préparez les exercices 12 à 15." },
    { ...base, title: "Chapitre 4 : fonctions logarithmes", starts_at: new Date(now + 26 * h).toISOString(), duration_min: 90, meeting_url: room("demain") },
    { ...base, title: "Correction du devoir surveillé", starts_at: new Date(now - 50 * h).toISOString(), duration_min: 60, meeting_url: room("passe") },
  ]).select(), "cours en ligne");
  const past = sessions[2];
  const present = (enr ?? []).slice(0, Math.max(1, Math.floor((enr ?? []).length * 0.75))).map((e) => e.student_id);
  if (!present.includes(awa.id)) present.push(awa.id);
  check(await db.from("session_joins").insert(present.map((student_id) => ({ session_id: past.id, student_id, school_id: S, joined_at: new Date(now - 50 * h + 3 * 60e3).toISOString() }))), "présences");
  const works = check(await db.from("assignments").insert([
    { ...base, kind: "devoir", title: "Exercices sur les suites (série 3)", body: "Faites les exercices 1 à 5. Rédigez proprement chaque étape.", due_at: new Date(now + 3 * 24 * h).toISOString() },
    { ...base, kind: "devoir", title: "Problème : étude de fonction", body: "Étudiez la fonction f(x) = x·ln(x) sur ]0 ; +∞[.", due_at: new Date(now - 24 * h).toISOString() },
    { ...base, kind: "ressource", title: "Fiche de cours : limites et continuité", body: "Fiche de synthèse à relire avant le prochain cours.", link_url: "https://fr.wikipedia.org/wiki/Limite_(math%C3%A9matiques)" },
  ]).select(), "devoirs");
  check(await db.from("submissions").insert({ assignment_id: works[1].id, school_id: S, student_id: awa.id,
    body: "f'(x) = ln(x) + 1, qui s'annule en x = 1/e. La fonction est décroissante puis croissante, minimum -1/e.",
    feedback: "Très bien, la rédaction est claire. Pensez à donner les limites aux bornes.", submitted_at: new Date(now - 30 * h).toISOString() }), "travail rendu");
}

// Vie scolaire (données fictives) : emplois du temps, notes, absences, informations et agenda
async function seedVieScolaire(S) {
  const { data: classes } = await db.from("classes").select("id, name").eq("school_id", S);
  const { data: admin } = await db.from("memberships").select("user_id").eq("school_id", S).eq("role", "admin").limit(1).single();
  const day = (offset) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);
  const CRENEAUX = [["08:00", "10:00"], ["10:00", "12:00"], ["15:00", "17:00"]];
  const TITRES = ["Interrogation écrite", "Devoir surveillé n°1", "Devoir maison", "Exposé", "Devoir surveillé n°2"];
  for (const c of classes) {
    const { data: cs } = await db.from("class_subjects").select("subject_id, teacher_id, coefficient").eq("class_id", c.id);
    // Emploi du temps : chaque matière revient selon son coefficient, sur 5 jours × 3 créneaux
    const pool = [];
    for (let k = 0; k < 3; k++) for (const x of cs) if (k < Math.min(3, Math.ceil(x.coefficient / 2))) pool.push(x);
    const slots = [];
    let i = 0;
    for (let d = 1; d <= 5; d++) for (const [starts, ends] of CRENEAUX) {
      if (d === 3 && starts === "15:00") continue; // mercredi après-midi libre
      const x = pool[i++ % pool.length];
      slots.push({ school_id: S, class_id: c.id, subject_id: x.subject_id, teacher_id: x.teacher_id, weekday: d, starts, ends, room: String(10 + (i % 12)) });
    }
    check(await db.from("timetable_slots").insert(slots), "emploi du temps");

    // Notes : 2 à 3 évaluations par matière au semestre 1
    const { data: enr } = await db.from("enrollments").select("student_id, students(email)").eq("class_id", c.id);
    const level = new Map(enr.map((e) => [e.student_id, e.students?.email === `eleve.awa@${DOMAIN}` ? 3.5 : (rnd() - 0.5) * 7]));
    for (const x of cs) {
      const n = 2 + Math.floor(rnd() * 2);
      const evs = check(await db.from("evaluations").insert(Array.from({ length: n }, (_, k) => ({
        school_id: S, class_id: c.id, subject_id: x.subject_id, teacher_id: x.teacher_id, title: TITRES[k % TITRES.length],
        eval_date: day(-60 + k * 20 + Math.floor(rnd() * 8)), period: 1, out_of: 20, coefficient: k === 1 ? 2 : 1,
      }))).select("id"), "évaluations");
      const grades = [];
      for (const ev of evs) for (const e of enr) {
        const r = rnd();
        if (r < 0.04) { grades.push({ evaluation_id: ev.id, student_id: e.student_id, school_id: S, value: null, status: "absent" }); continue; }
        const v = Math.max(0, Math.min(20, 11 + level.get(e.student_id) + (rnd() - 0.5) * 8));
        grades.push({ evaluation_id: ev.id, student_id: e.student_id, school_id: S, value: Math.round(v * 2) / 2, status: "note" });
      }
      check(await db.from("grades").insert(grades), "notes");
    }

    // Absences et retards : quelques-uns par classe
    const att = [];
    for (const e of enr) {
      if (e.students?.email === `eleve.awa@${DOMAIN}`) continue;
      if (rnd() < 0.25) att.push({ school_id: S, student_id: e.student_id, class_id: c.id, kind: "absence", day: day(-Math.ceil(rnd() * 40)), starts: "08:00", ends: "12:00", justified: rnd() < 0.6, reason: null, recorded_by: admin.user_id });
      if (rnd() < 0.2) att.push({ school_id: S, student_id: e.student_id, class_id: c.id, kind: "retard", day: day(-Math.ceil(rnd() * 40)), starts: "08:00", minutes: 5 + Math.floor(rnd() * 20), recorded_by: admin.user_id });
    }
    const awa = enr.find((e) => e.students?.email === `eleve.awa@${DOMAIN}`);
    if (awa) att.push(
      { school_id: S, student_id: awa.student_id, class_id: c.id, kind: "absence", day: day(-3), starts: "08:00", ends: "10:00", justified: false, recorded_by: admin.user_id },
      { school_id: S, student_id: awa.student_id, class_id: c.id, kind: "absence", day: day(-17), starts: "15:00", ends: "17:00", justified: true, reason: "Rendez-vous médical (certificat remis)", recorded_by: admin.user_id },
      { school_id: S, student_id: awa.student_id, class_id: c.id, kind: "retard", day: day(-8), starts: "08:00", minutes: 10, recorded_by: admin.user_id },
    );
    if (att.length) check(await db.from("attendance").insert(att.map((a) => ({ justified: false, reason: null, ends: null, minutes: null, ...a }))), "absences");
  }

  const tle = classes.find((c) => c.name === "Tle S2");
  check(await db.from("announcements").insert([
    { school_id: S, title: "Réunion parents-professeurs du premier semestre", audience: "familles", created_by: admin.user_id,
      body: "Les parents sont invités à rencontrer l'équipe pédagogique le samedi 19 décembre de 9h à 13h. Merci de vous présenter au secrétariat à votre arrivée." },
    { school_id: S, title: "Congés de fin d'année", audience: "tous", created_by: admin.user_id, published_at: new Date(Date.now() - 2 * 864e5).toISOString(),
      body: "Les cours s'arrêtent le mercredi 23 décembre après les cours et reprennent le lundi 4 janvier." },
    { school_id: S, title: "Bac blanc : convocations", audience: "familles", class_id: tle?.id ?? null, created_by: admin.user_id, published_at: new Date(Date.now() - 5 * 864e5).toISOString(),
      body: "Le bac blanc des classes de Terminale aura lieu du 11 au 15 janvier. Les convocations seront remises en classe." },
  ].map((a) => ({ class_id: null, published_at: new Date().toISOString(), ...a }))), "informations");
  const at = (offset, h) => new Date(`${day(offset)}T${h}:00Z`).toISOString();
  check(await db.from("school_events").insert([
    { school_id: S, title: "Conseil de classe · Terminales", starts_at: at(6, "15:00"), ends_at: at(6, "18:00"), location: "Salle des professeurs", created_by: admin.user_id },
    { school_id: S, title: "Réunion parents-professeurs", starts_at: at(9, "09:00"), ends_at: at(9, "13:00"), location: "Cour principale", created_by: admin.user_id },
    { school_id: S, title: "Journée culturelle", description: "Spectacles, exposés et stands préparés par les élèves.", starts_at: at(12, "09:00"), location: "Préau", created_by: admin.user_id },
    { school_id: S, title: "Bac blanc", class_id: tle?.id ?? null, starts_at: at(32, "08:00"), ends_at: at(36, "12:00"), created_by: admin.user_id },
  ].map((e) => ({ description: null, ends_at: null, location: null, class_id: null, ...e }))), "agenda");
}

main().catch((e) => { console.error(e); process.exit(1); });
