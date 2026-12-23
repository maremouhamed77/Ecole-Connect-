// « Vie de l'école » : chaque école a sa liste, son contenu et ses fichiers ; la base refuse le reste.
// Crée puis supprime ses propres écoles : base LOCALE uniquement.
// Usage : node --env-file=.env.local scripts/test-vie-ecole.mjs
import { createClient } from "@supabase/supabase-js";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!/127\.0\.0\.1|localhost/.test(URL_ ?? "")) { console.error("Refusé : ce script ne s'exécute que sur une base locale."); process.exit(2); }
const client = (key = ANON) => createClient(URL_, key, { auth: { persistSession: false } });
const svc = client(process.env.SUPABASE_SERVICE_ROLE_KEY);
const run = Date.now().toString(36), PWD = "VieEcole2026!", users = [], schools = [], paths = [];
let ok = 0, ko = 0;
const t = (name, cond, info = "") => { if (cond) { ok++; console.log("  ✓", name); } else { ko++; console.log("  ✗ ÉCHEC :", name, info); } };
const must = ({ data, error }, what) => { if (error) throw new Error(`${what} : ${error.message}`); return data; };
const one = async (table, row) => must(await svc.from(table).insert(row).select().single(), table);
const refused = (name, r, re) => t(name, !!r.error && (!re || re.test(r.error.message)), JSON.stringify(r.error ?? r.data));
const none = (name, r) => t(name, !r.data?.length, JSON.stringify(r.data ?? r.error));

async function account(name, school_id, role) {
  const email = `${name}.${run}@vie.example`.toLowerCase();
  const { user } = must(await svc.auth.admin.createUser({ email, password: PWD, email_confirm: true, user_metadata: { full_name: name } }), name);
  users.push(user.id);
  must(await svc.from("memberships").insert({ school_id, user_id: user.id, role }), "accès");
  const c = client(); must(await c.auth.signInWithPassword({ email, password: PWD }), "connexion");
  return { c, id: user.id };
}
async function school(tag, school_type = "lycee") {
  const s = await one("schools", { name: `École ${tag}`, code: `VIE-${tag}-${run}`.toUpperCase().slice(0, 20), school_type });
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
  must(await svc.from("class_delegates").insert({ ...sid, class_id: c1.id, student_id: st[0] }), "délégué");
  const secs = must(await svc.from("life_sections").select("*").eq("school_id", s.id), "rubriques");
  return { id: s.id, sid, c1, c2, admin: admin.c, teacher: teacher.c, parent: parent.c, e: [e1.c, e2.c, e3.c], eid: [e1.id, e2.id, e3.id], st, sec: Object.fromEntries(secs.map((x) => [x.slug, x])) };
}
const join = (c, student, target, extra = {}) => c.rpc("set_participation", { p_activity: target.activity ?? null, p_event: target.event ?? null, p_student: student, p_join: true, ...extra });

try {
  const [A, B] = await Promise.all([school("A"), school("B", "superieur")]);
  const titles = async (c) => (await c.from("life_sections").select("title").eq("visible", true).order("position")).data.map((x) => x.title);

  console.log("\nUne liste par école");
  t("modèle du lycée et du supérieur différents", A.sec.sorties.title === "Sorties et voyages" && B.sec.sorties.title === "Voyages d'études");
  const type = (school_type) => svc.from("schools").update({ school_type }).eq("id", A.id), named = async () => (await A.admin.from("life_sections").select("title").in("slug", ["sorties", "concours"]).order("position")).data.map((x) => x.title).join();
  must(await A.admin.from("life_sections").update({ title: "Olympiades" }).eq("slug", "concours").select(), "renommer"); await type("superieur");
  t("type corrigé : le modèle suit, le nom choisi par l'école reste", (await named()) === "Voyages d'études,Olympiades", await named()); await type("lycee");
  must(await A.admin.from("life_sections").update({ visible: false }).gt("position", 40).select(), "masquer");
  const journal = must(await A.admin.from("life_sections").insert({ ...A.sid, slug: "journal", title: "Journal du lycée", position: 45 }).select().single(), "ajouter");
  must(await B.admin.from("life_sections").update({ visible: false }).gt("position", 30).select(), "masquer B");
  must(await B.admin.from("life_sections").update({ title: "Associations" }).eq("id", B.sec.clubs.id).select(), "renommer B");
  const [la, lb] = [await titles(A.e[0]), await titles(B.e[0])];
  t("X : 5 rubriques, dont la sienne", la.length === 5 && la.includes("Journal du lycée"), la.join());
  t("Y : 3 rubriques, avec ses noms", lb.length === 3 && lb.includes("Associations"), lb.join());
  none("la rubrique de X n'existe nulle part chez Y, même pour sa direction", await B.admin.from("life_sections").select("id").eq("school_id", A.id));
  refused("Y n'ajoute rien chez X", await B.admin.from("life_sections").insert({ ...A.sid, slug: "pirate", title: "Intrusion" }));
  none("Y ne modifie rien chez X", await B.admin.from("life_sections").update({ title: "Intrusion" }).eq("id", journal.id).select());
  none("Y ne supprime rien chez X", await B.admin.from("life_sections").delete().eq("id", journal.id).select());
  refused("une rubrique ne change pas d'école", await A.admin.from("life_sections").update({ school_id: B.id }).eq("id", journal.id));
  none("une rubrique de base ne se supprime pas", await A.admin.from("life_sections").delete().eq("id", A.sec.evenements.id).select());
  refused("un élève ne crée pas de rubrique", await A.e[0].from("life_sections").insert({ ...A.sid, slug: "eleve", title: "Élève" }));

  console.log("\nPublic d'une rubrique");
  const act = async (S, slug, extra = {}) => must(await S.admin.from("life_activities").insert({ ...S.sid, section_id: S.sec[slug].id, title: "Fiche " + slug, ...extra }).select().single(), slug);
  const club = await act(A, "clubs", { capacity: 1 });
  must(await A.admin.from("life_sections").update({ audience: ["parent"] }).eq("id", A.sec.clubs.id).select(), "public");
  none("réservée aux parents : l'élève ne voit pas la rubrique", await A.e[0].from("life_sections").select("id").eq("id", A.sec.clubs.id));
  none("ni sa fiche", await A.e[0].from("life_activities").select("id").eq("id", club.id));
  refused("ni ne s'y inscrit", await join(A.e[0], A.st[0], { activity: club.id }));
  t("le parent la voit", (await A.parent.from("life_activities").select("id").eq("id", club.id)).data?.length === 1);
  refused("un public vide est refusé", await A.admin.from("life_sections").update({ audience: [] }).eq("id", A.sec.clubs.id));
  must(await A.admin.from("life_sections").update({ audience: ["student", "parent", "teacher"] }).eq("id", A.sec.clubs.id).select(), "public");
  t("l'enseignant voit la fiche", (await A.teacher.from("life_activities").select("id").eq("id", club.id)).data?.length === 1);

  console.log("\nInscriptions");
  refused("un élève de Y ne s'inscrit pas chez X", await join(B.e[0], B.st[0], { activity: club.id }));
  refused("on n'inscrit pas un camarade", await join(A.e[1], A.st[0], { activity: club.id }));
  refused("on n'écrit pas directement dans la table", await A.e[0].from("life_signups").insert({ ...A.sid, activity_id: club.id, student_id: A.st[0] }));
  const race = await Promise.all([join(A.e[0], A.st[0], { activity: club.id }), join(A.e[1], A.st[1], { activity: club.id })]);
  t("une place, deux clics simultanés : un seul inscrit", race.filter((r) => !r.error).length === 1, JSON.stringify(race.map((r) => r.error?.message)));
  const win = race[0].error ? 1 : 0;
  none("les autres élèves ne voient pas qui est inscrit", await A.e[1 - win].from("life_signups").select("id"));
  t("mais voient le nombre", (await A.e[1 - win].rpc("life_counts", { p_school: A.id })).data?.[0]?.n === 1);
  none("Y ne lit pas les nombres de X", await B.admin.rpc("life_counts", { p_school: A.id }));
  must(await join(A.e[win], A.st[win], { activity: club.id }, { p_join: false }), "départ");
  t("la place se libère", !(await join(A.e[1 - win], A.st[1 - win], { activity: club.id })).error);
  const trip = await act(A, "sorties");
  refused("au lycée, l'élève ne s'inscrit pas seul à une sortie", await join(A.e[0], A.st[0], { activity: trip.id }), /parent/);
  t("son parent l'inscrit", !(await join(A.parent, A.st[0], { activity: trip.id })).error);
  refused("mais pas l'enfant d'un autre", await join(A.parent, A.st[1], { activity: trip.id }));
  must(await B.admin.from("life_sections").update({ visible: true }).eq("id", B.sec.sorties.id).select(), "voyages");
  t("dans le supérieur, l'étudiant s'inscrit lui-même", !(await join(B.e[0], B.st[0], { activity: (await act(B, "sorties")).id })).error);
  const only = await act(A, "clubs", { class_id: A.c1.id });
  none("une fiche de 2nde A est invisible en 2nde B", await A.e[2].from("life_activities").select("id").eq("id", only.id));
  refused("et fermée à ses élèves", await join(A.e[2], A.st[2], { activity: only.id }));
  refused("inscriptions terminées", await join(A.e[0], A.st[0], { activity: (await act(A, "clubs", { signup_until: "2026-01-01" })).id }), /terminées/);
  const ev = await one("school_events", { ...A.sid, title: "Fête", starts_at: new Date(Date.now() + 864e5).toISOString() });
  refused("événement sans inscription", await join(A.e[0], A.st[0], { event: ev.id }));
  must(await A.admin.from("school_events").update({ signup_open: true }).eq("id", ev.id).select(), "ouvrir");
  t("événement ouvert", !(await join(A.e[0], A.st[0], { event: ev.id })).error);

  console.log("\nParrainage");
  must(await A.admin.from("life_sections").update({ visible: true }).eq("id", A.sec.parrainage.id).select(), "parrainage");
  const buddy = await act(A, "parrainage");
  refused("il faut choisir un rôle", await join(A.e[0], A.st[0], { activity: buddy.id }));
  must(await join(A.e[0], A.st[0], { activity: buddy.id }, { p_role: "parrain" }), "parrain"); must(await join(A.e[1], A.st[1], { activity: buddy.id }, { p_role: "filleul" }), "filleul");
  const pair = (m) => A.admin.from("life_signups").update({ mentor_id: m }).eq("activity_id", buddy.id).eq("role", "filleul").select();
  refused("un parrain non inscrit est refusé", await pair(A.st[2]));
  must(await pair(A.st[0]), "binôme");
  const [p1, p2, p3] = await Promise.all([0, 1, 2].map(async (i) => (await A.e[i].rpc("my_pairs")).data));
  t("chacun voit son binôme, les autres rien", p1?.[0]?.side === "filleul" && p2?.[0]?.side === "parrain" && !p3?.length, JSON.stringify([p1, p2, p3]));
  must(await join(A.e[0], A.st[0], { activity: buddy.id }, { p_join: false }), "départ du parrain");
  t("le parrain part : le filleul est libéré", !(await A.e[1].rpc("my_pairs")).data?.length);

  console.log("\nIdées des délégués");
  const idea = (S, i, extra = {}) => S.e[i].from("life_activities").insert({ ...S.sid, section_id: S.sec.evenements.id, title: "Tournoi", starts_at: new Date(Date.now() + 9 * 864e5).toISOString(), status: "proposee", proposed_by: S.st[i], created_by: S.eid[i], ...extra }).select();
  refused("un élève non délégué ne propose pas", await idea(A, 1));
  refused("un délégué ne publie pas lui-même", await idea(A, 0, { status: "publiee" }));
  refused("ni chez une autre école", await idea(A, 0, { school_id: B.id, section_id: B.sec.evenements.id }));
  const [mine] = must(await idea(A, 0), "idée");
  none("l'idée reste invisible des camarades", await A.e[1].from("life_activities").select("id").eq("id", mine.id));
  refused("le délégué ne décide pas", await A.e[0].rpc("decide_idea", { p_id: mine.id, p_accept: true }));
  refused("la direction de Y non plus", await B.admin.rpc("decide_idea", { p_id: mine.id, p_accept: true }));
  must(await A.admin.rpc("decide_idea", { p_id: mine.id, p_accept: true, p_reply: "Bravo" }), "réponse");
  t("acceptée : elle entre dans l'agenda de l'école", (await A.e[1].from("school_events").select("signup_open").eq("title", "Tournoi")).data?.[0]?.signup_open === true);
  none("les délégués de X sont inconnus de Y", await B.admin.rpc("delegates_directory", { p_school: A.id }));
  t("un élève voit seulement les délégués de sa classe", (await A.e[1].rpc("delegates_directory", { p_school: A.id })).data?.length === 1 && !(await A.e[2].rpc("delegates_directory", { p_school: A.id })).data?.length);

  console.log("\nPhotos et documents");
  const bucket = (c) => c.storage.from("vie-ecole"), png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const path = `${A.id}/${crypto.randomUUID()}.png`; paths.push(path);
  const put = (c, p, type = "image/png") => bucket(c).upload(p, png, { contentType: type });
  t("la direction envoie une photo", !(await put(A.admin, path)).error);
  const file = must(await A.admin.from("life_files").insert({ ...A.sid, activity_id: only.id, path, name: "photo.png", mime: "image/png", size: png.length }).select().single(), "fichier");
  t("un élève de la classe l'ouvre", !!(await bucket(A.e[0]).createSignedUrl(path, 60)).data?.signedUrl);
  t("un élève d'une autre classe non", !(await bucket(A.e[2]).createSignedUrl(path, 60)).data?.signedUrl);
  t("la direction de Y non plus", !(await bucket(B.admin).createSignedUrl(path, 60)).data?.signedUrl && !(await B.admin.from("life_files").select("id").eq("id", file.id)).data?.length);
  refused("Y n'envoie rien dans le dossier de X", await put(B.admin, `${A.id}/${crypto.randomUUID()}.png`));
  refused("un élève n'envoie rien", await put(A.e[0], `${A.id}/${crypto.randomUUID()}.png`));
  refused("un fichier HTML est refusé", await put(A.admin, `${A.id}/${crypto.randomUUID()}.html`, "text/html"));
  refused("Y ne rattache pas un fichier à une fiche de X", await B.admin.from("life_files").insert({ ...B.sid, activity_id: only.id, path: `${B.id}/x.png`, name: "x", mime: "image/png", size: 1 }));
  await bucket(B.admin).remove([path]);
  t("Y n'efface pas la photo de X", !!(await bucket(A.admin).download(path)).data);
  const anon = client();
  t("sans connexion, rien n'est lisible", (await Promise.all(["life_sections", "life_activities", "life_signups", "life_files"].map((x) => anon.from(x).select("id")))).every((r) => !r.data?.length) && !(await bucket(anon).createSignedUrl(path, 60)).data);
} catch (e) { ko++; console.log("  ✗ ARRÊT :", e.message); } finally {
  if (paths.length) await svc.storage.from("vie-ecole").remove(paths);
  for (const x of ["life_activities", "class_subjects", "enrollments", "classes"]) await svc.from(x).delete().in("school_id", schools);
  const { error } = await svc.from("schools").delete().in("id", schools);
  if (error) { ko++; console.log("nettoyage :", error.message); }
  await Promise.all(users.map((id) => svc.auth.admin.deleteUser(id)));
}
console.log(`\nRésultat : ${ok} réussis, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
